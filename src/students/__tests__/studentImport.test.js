import fs from 'node:fs';
import path from 'node:path';

import { ok } from '../../contracts';
import { confirmStudentImport, previewStudentImport } from '../importService';

const FIXTURES_DIR = path.resolve('scripts/fixtures');

function createFsIo() {
  return {
    async readBytes(fileUri) {
      if (!fs.existsSync(fileUri)) {
        return { exists: false, size: 0, bytes: new Uint8Array(0) };
      }
      const buf = fs.readFileSync(fileUri);
      return { exists: true, size: buf.byteLength, bytes: new Uint8Array(buf) };
    },
  };
}

describe('Member B M2 student import', () => {
  const io = createFsIo();

  it('should preview 100 valid students with zero errors and keep "001" as text', async () => {
    let confirmCalled = false;
    const res = await previewStudentImport(
      { fileUri: path.join(FIXTURES_DIR, 'students_100.xlsx'), classId: 1 },
      {
        io,
        listStudentsFn: async () => ok([]),
      }
    );

    expect(res.ok).toBe(true);
    expect(res.data.needsManualMapping).toBe(false);
    expect(res.data.validRows).toHaveLength(100);
    expect(res.data.errors).toHaveLength(0);
    expect(res.data.validRows[0].rollNo).toBe('001');
    expect(typeof res.data.validRows[0].rollNo).toBe('string');
    expect(confirmCalled).toBe(false);
  });

  it('should preview 500 valid students cleanly', async () => {
    const res = await previewStudentImport(
      { fileUri: path.join(FIXTURES_DIR, 'students_500.xlsx'), classId: 1 },
      { io, listStudentsFn: async () => ok([]) }
    );
    expect(res.ok).toBe(true);
    expect(res.data.validRows).toHaveLength(500);
    expect(res.data.errors).toHaveLength(0);
    expect(res.data.validRows[499].rollNo).toBe('500');
  });

  it('should report exact row-numbered errors and roll gap warning on bad fixture without saving', async () => {
    const res = await previewStudentImport(
      { fileUri: path.join(FIXTURES_DIR, 'students_bad.xlsx'), classId: 1 },
      { io, listStudentsFn: async () => ok([{ id: 1 }]) }
    );
    expect(res.ok).toBe(true);
    expect(res.data.existingRosterCount).toBe(1);

    const errByCode = res.data.errors.map((e) => `${e.rowNumber}:${e.code}`);
    expect(errByCode).toContain('4:DUPLICATE_ROLL');
    expect(errByCode).toContain('6:DUPLICATE_USN');
    expect(errByCode).toContain('7:MISSING_NAME');
    expect(errByCode).toContain('8:MISSING_ROLL');
    expect(errByCode).toContain('9:MISSING_USN');

    expect(res.data.warnings.some((w) => w.code === 'ROLL_GAP')).toBe(true);
  });

  it('should delegate confirmStudentImport to Member A upsertRosterFn', async () => {
    let receivedArgs = null;
    const res = await confirmStudentImport(
      {
        classId: 42,
        validRows: [{ rollNo: '001', usn: '1RV24CS001', name: 'Alice' }],
        mode: 'merge',
      },
      {
        upsertRosterFn: async (args) => {
          receivedArgs = args;
          return ok({ added: 1, updated: 0, deactivated: 0, reactivated: 0, totalActive: 1 });
        },
      }
    );

    expect(res.ok).toBe(true);
    expect(res.data.added).toBe(1);
    expect(receivedArgs).toEqual({
      classId: 42,
      students: [{ rollNo: '001', usn: '1RV24CS001', name: 'Alice' }],
      mode: 'merge',
    });
  });
});
