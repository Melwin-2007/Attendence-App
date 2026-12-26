import {
  buildChangeLog,
  buildSessionLog,
  buildSubjectMatrix,
  buildSummarySheet,
  safeTextCellValue,
  sanitizeSheetName,
} from '../workbookData';

describe('Member B M3 pure workbook data builders', () => {
  it('should compute 27 present and 3 absent as 90% and keep NULL blank', () => {
    const subject = { id: 1, name: 'DBMS', code: 'CS304' };
    const students = [
      { id: 1, rollNo: '001', usn: '1RV24CS001', name: 'Alice', sortOrder: 0, isActive: 1 },
      { id: 2, rollNo: '002', usn: '1RV24CS002', name: 'Bob', sortOrder: 1, isActive: 1 },
    ];

    const sessions = [];
    const records = [];
    for (let i = 1; i <= 30; i += 1) {
      sessions.push({
        id: i,
        subjectId: 1,
        sessionDate: `2026-10-${String(i).padStart(2, '0')}`,
        slotNumber: 1,
        status: 'COMPLETED',
      });
      records.push({
        sessionId: i,
        studentId: 1,
        status: i <= 27 ? 'P' : 'A',
      });
      // Bob is unmarked (NULL) in every session.
      records.push({
        sessionId: i,
        studentId: 2,
        status: null,
      });
    }

    const matrix = buildSubjectMatrix({ subject, students, sessions, records });
    expect(matrix.rows[0].present).toBe(27);
    expect(matrix.rows[0].absent).toBe(3);
    expect(matrix.rows[0].percentage).toBe(90);

    // NULL is never treated as Absent and 0/0 gives null.
    expect(matrix.rows[1].present).toBe(0);
    expect(matrix.rows[1].absent).toBe(0);
    expect(matrix.rows[1].percentage).toBeNull();
  });

  it('should exclude cancelled and unfinished sessions from matrix/summary but keep them in Session Log', () => {
    const subjects = [{ id: 1, name: 'OS', code: 'CS302' }];
    const students = [
      { id: 1, rollNo: '001', usn: '1RV24CS001', name: 'One', sortOrder: 0, isActive: 1 },
    ];
    const sessions = [
      { id: 1, subjectId: 1, sessionDate: '2026-10-01', slotNumber: 1, status: 'COMPLETED' },
      { id: 2, subjectId: 1, sessionDate: '2026-10-01', slotNumber: 2, status: 'COMPLETED' },
      { id: 3, subjectId: 1, sessionDate: '2026-10-02', slotNumber: 1, status: 'CANCELLED', cancelReason: 'Holiday' },
      { id: 4, subjectId: 1, sessionDate: '2026-10-03', slotNumber: 1, status: 'IN_PROGRESS' },
      { id: 5, subjectId: 1, sessionDate: '2026-10-04', slotNumber: 1, status: 'PAUSED' },
      { id: 6, subjectId: 1, sessionDate: '2026-10-05', slotNumber: 1, status: 'REVIEW' },
    ];
    const records = [
      { sessionId: 1, studentId: 1, status: 'P' },
      { sessionId: 2, studentId: 1, status: 'A' },
      { sessionId: 3, studentId: 1, status: 'A' },
      { sessionId: 4, studentId: 1, status: 'A' },
    ];

    const matrix = buildSubjectMatrix({ subject: subjects[0], students, sessions, records });
    expect(matrix.columns).toHaveLength(2);
    expect(matrix.columns.map((c) => c.header)).toEqual([
      '2026-10-01 (S1)',
      '2026-10-01 (S2)',
    ]);
    expect(matrix.rows[0].present).toBe(1);
    expect(matrix.rows[0].absent).toBe(1);
    expect(matrix.rows[0].percentage).toBe(50);

    const summary = buildSummarySheet({ students, subjectMatrices: [matrix] });
    expect(summary.rows[0].overallPercentage).toBe(50);

    const sessionLog = buildSessionLog({ subjects, sessions, records });
    expect(sessionLog).toHaveLength(6);
    expect(sessionLog.find((s) => s.sessionId === 3).cancelReason).toBe('Holiday');
  });

  it('should handle no sessions without divide-by-zero', () => {
    const subject = { id: 1, name: 'Empty Subject' };
    const students = [
      { id: 1, rollNo: '001', usn: '1RV24CS001', name: 'One', sortOrder: 0, isActive: 1 },
    ];
    const matrix = buildSubjectMatrix({ subject, students, sessions: [], records: [] });
    expect(matrix.columns).toHaveLength(0);
    expect(matrix.rows[0].percentage).toBeNull();

    const summary = buildSummarySheet({ students, subjectMatrices: [matrix] });
    expect(summary.rows[0].overallPercentage).toBeNull();
  });

  it('should sanitize sheet names, enforce 31 chars, and deduplicate collisions safely', () => {
    const used = new Set();
    const s1 = sanitizeSheetName("  'A/B:C*D?E[F]\\G'  ", used);
    expect(s1.length <= 31).toBe(true);
    expect(/[\\/?*[\]:]/.test(s1)).toBe(false);

    const longBase = 'Introduction to Very Long Engineering Mathematics';
    const l1 = sanitizeSheetName(longBase, used);
    const l2 = sanitizeSheetName(longBase, used);
    const l3 = sanitizeSheetName(longBase, used);

    expect(l1.length <= 31).toBe(true);
    expect(l2.length <= 31).toBe(true);
    expect(l3.length <= 31).toBe(true);
    expect(new Set([l1, l2, l3]).size).toBe(3);
    expect(l2.endsWith('_2')).toBe(true);
    expect(l3.endsWith('_3')).toBe(true);
  });

  it('should flag Excel formula-injection triggers and keep text literal', () => {
    for (const risky of ['=SUM(A1:A2)', '+1', '-cmd', '@evil', '\tTAB', '\rCR']) {
      const safe = safeTextCellValue(risky);
      expect(safe.isFormulaRisk).toBe(true);
      expect(safe.text).toBe(risky);
      expect(safe.numFmt).toBe('@');
    }
    expect(safeTextCellValue('Aarav Sharma').isFormulaRisk).toBe(false);
  });

  it('should build chronological change log rows', () => {
    const log = buildChangeLog({
      subjects: [{ id: 1, name: 'OS' }],
      sessions: [{ id: 10, subjectId: 1, sessionDate: '2026-10-05' }],
      students: [{ id: 1, rollNo: '001', usn: '1RV24CS001', name: 'Alice' }],
      events: [
        { id: 2, sessionId: 10, studentId: 1, previousStatus: 'P', newStatus: 'A', source: 'HISTORY_CORRECT', reason: 'Fix', createdAt: 't2' },
        { id: 1, sessionId: 10, studentId: 1, previousStatus: 'A', newStatus: 'P', source: 'REVIEW_CORRECT', reason: '', createdAt: 't1' },
      ],
    });
    expect(log.map((e) => e.eventId)).toEqual([1, 2]);
    expect(log[1].rollNo).toBe('001');
    expect(log[1].subjectName).toBe('OS');
  });
});
