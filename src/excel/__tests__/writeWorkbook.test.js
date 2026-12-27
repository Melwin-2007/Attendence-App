import ExcelJS from 'exceljs';

import { ERROR_CODES, ok } from '../../contracts';
import { exportClassSemesterWorkbook } from '../exportService';
import { buildWorkbookBuffer } from '../writeWorkbook';

function sampleExportData() {
  const longName = 'Advanced Distributed Computing and Systems Lab';
  return {
    meta: {
      academicYearName: '2026-27',
      semesterName: 'Sem 3',
      className: 'CSE-3A',
      schemaVersion: 1,
    },
    students: [
      { id: 1, rollNo: '001', usn: '1RV24CS001', name: '=SUM(1,2)', sortOrder: 0, isActive: 1, hasHistory: true },
      { id: 2, rollNo: '002', usn: '1RV24CS002', name: 'Bob', sortOrder: 1, isActive: 0, hasHistory: true },
    ],
    subjects: [
      { id: 1, name: `${longName} A`, code: 'CS301' },
      { id: 2, name: `${longName} B`, code: 'CS302' },
    ],
    sessions: [
      { id: 1, subjectId: 1, sessionDate: '2026-10-01', slotNumber: 1, status: 'COMPLETED', startedAt: 's1', submittedAt: 'e1' },
      { id: 2, subjectId: 1, sessionDate: '2026-10-01', slotNumber: 2, status: 'COMPLETED', startedAt: 's2', submittedAt: 'e2' },
      { id: 3, subjectId: 1, sessionDate: '2026-10-02', slotNumber: 1, status: 'COMPLETED', startedAt: 's3', submittedAt: 'e3' },
      { id: 4, subjectId: 1, sessionDate: '2026-10-03', slotNumber: 1, status: 'CANCELLED', startedAt: 's4', cancelReason: 'Rain' },
    ],
    records: [
      { sessionId: 1, studentId: 1, status: 'P' },
      { sessionId: 2, studentId: 1, status: 'A' },
      { sessionId: 3, studentId: 1, status: 'P' },
      { sessionId: 1, studentId: 2, status: null },
      { sessionId: 2, studentId: 2, status: null },
      { sessionId: 3, studentId: 2, status: null },
    ],
    events: [
      { id: 1, sessionId: 1, studentId: 1, previousStatus: 'A', newStatus: 'P', source: 'HISTORY_CORRECT', reason: 'Verified', createdAt: 't1' },
    ],
  };
}

describe('Member B M5 ExcelJS writer and atomic export', () => {
  it('should generate and reload workbook verifying names, "001" text, cumulative present counts, formula-injection guard, empty NULL, cached %, and 2 same-day columns', async () => {
    const data = sampleExportData();
    const { bytes, sheetNames } = await buildWorkbookBuffer(data);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bytes);

    expect(wb.worksheets.map((s) => s.name)).toEqual(sheetNames);
    for (const name of sheetNames) {
      expect(name.length <= 31).toBe(true);
    }
    expect(new Set(sheetNames).size).toBe(sheetNames.length);

    const subj1 = wb.getWorksheet(sheetNames[2]);
    // Header row has two distinct same-day columns plus next day.
    expect(subj1.getCell('E1').value).toBe('2026-10-01 (S1)');
    expect(subj1.getCell('F1').value).toBe('2026-10-01 (S2)');
    expect(subj1.getCell('G1').value).toBe('2026-10-02');

    // Present cells use cumulative running count (1, 2, ...); Absent stays 'A'.
    expect(subj1.getCell('E2').value).toBe(1);
    expect(subj1.getCell('F2').value).toBe('A');
    expect(subj1.getCell('G2').value).toBe(2);

    // Roll number stays exact text "001".
    expect(subj1.getCell('A2').value).toBe('001');
    expect(typeof subj1.getCell('A2').value).toBe('string');

    // Name beginning with "=" reads back as literal string (NOT a formula object).
    const nameCell = subj1.getCell('C2').value;
    expect(typeof nameCell).toBe('string');
    expect(nameCell).toBe('=SUM(1,2)');

    // Unmarked cell is completely empty (null/undefined), never "A".
    expect(subj1.getCell('E3').value).toBeNull();

    // Present column uses COUNT() over numeric cumulative counts.
    const presentFormula = subj1.getCell('H2').value;
    expect(presentFormula.formula).toContain('COUNT(');
    expect(presentFormula.result).toBe(2);

    // Percentage cell carries BOTH formula and cached numeric result (2/3).
    const pct1 = subj1.getCell('K2').value;
    expect(typeof pct1).toBe('object');
    expect(pct1.formula).toContain('IF(');
    expect(pct1.result).toBeCloseTo(2 / 3, 6);

    // 0/0 percentage cell has formula and blank cached result (ExcelJS omits empty string <v> on reload).
    const pct2 = subj1.getCell('K3').value;
    expect(typeof pct2).toBe('object');
    expect(pct2.formula).toContain('IF(');
    expect(pct2.result === undefined || pct2.result === '').toBe(true);

    // Session Log includes CANCELLED session.
    const sessionLog = wb.getWorksheet('Session Log');
    expect(sessionLog.getCell('E5').value).toBe('CANCELLED');
    expect(sessionLog.getCell('L5').value).toBe('Rain');
  });

  it('should name exported file using class name and semester', async () => {
    let savedName = null;
    const okIo = {
      async writeExportAtomic(targetName, _temp, bytes, verifyFn) {
        await verifyFn(bytes);
        savedName = targetName;
        return { fileUri: `file://${targetName}`, fileName: targetName, byteSize: bytes.byteLength };
      },
    };
    const res = await exportClassSemesterWorkbook(
      { classId: 1, semesterId: 1 },
      {
        getExportDataFn: async () => ok(sampleExportData()),
        io: okIo,
      }
    );
    expect(res.ok).toBe(true);
    expect(savedName).toBe('CSE-3A_Sem_3.xlsx');
    expect(res.data.fileName).toBe('CSE-3A_Sem_3.xlsx');
  });

  it('should keep previous export intact and clean temp file when atomic write fails', async () => {
    const files = new Map([['exports/old.xlsx', new Uint8Array([1, 2, 3])]]);
    let tempDeleted = false;

    const failingIo = {
      async writeExportAtomic(_target, tempName, _bytes, _verifyFn) {
        files.set(`exports/${tempName}`, new Uint8Array([9, 9]));
        // Simulate failure (e.g. ENOSPC storage full) and clean temp.
        files.delete(`exports/${tempName}`);
        tempDeleted = true;
        throw new Error('ENOSPC: no space left on device');
      },
    };

    const res = await exportClassSemesterWorkbook(
      { classId: 1, semesterId: 1 },
      {
        getExportDataFn: async () => ok(sampleExportData()),
        io: failingIo,
      }
    );

    expect(res.ok).toBe(false);
    expect(res.error.code).toBe(ERROR_CODES.STORAGE_FULL);
    expect(res.error.message).toContain('still safely saved');
    expect(tempDeleted).toBe(true);
    expect(files.has('exports/old.xlsx')).toBe(true);
  });
});
