import {
  correctRecord,
  goToReview,
  markStudent,
  startSession,
  submitSession,
  cancelSession,
} from '../../attendance/engine';
import { ERROR_CODES } from '../../contracts';
import { getClassSemesterExportData } from '../exportData';
import { runMigrations } from '../../database/migrations';
import { upsertRoster } from '../../database/roster';
import {
  createAcademicYear,
  createClass,
  createSemester,
  createSubject,
} from '../../database/setup';
import { openTestDatabase } from '../../database/testAdapter';

describe('Member A M5 getClassSemesterExportData', () => {
  let db;

  beforeEach(async () => {
    db = openTestDatabase(':memory:');
    await runMigrations(db);
  });

  afterEach(async () => {
    await db.closeAsync();
  });

  it('should return consistent export snapshot including inactive students with history only', async () => {
    const year = (await createAcademicYear(db, { name: '2026-27' })).data;
    const sem = (await createSemester(db, { academicYearId: year.id, name: 'Sem 3' })).data;
    const otherSem = (await createSemester(db, { academicYearId: year.id, name: 'Sem 4' })).data;
    const cls = (await createClass(db, { semesterId: sem.id, name: 'CSE-3A' })).data;
    const subj = (await createSubject(db, { classId: cls.id, name: 'Networks' })).data;

    await upsertRoster(db, {
      classId: cls.id,
      students: [
        { rollNo: '001', usn: '1RV24CS001', name: 'Active One' },
        { rollNo: '002', usn: '1RV24CS002', name: 'Left With History' },
      ],
    });

    // Session 1: COMPLETED
    const s1 = await startSession(db, { classId: cls.id, subjectId: subj.id, sessionDate: '2026-12-22' });
    await markStudent(db, { sessionId: s1.data.session.id, recordId: s1.data.currentRecord.id, status: 'P', expectedPosition: 0 });
    await goToReview(db, { sessionId: s1.data.session.id });
    await submitSession(db, { sessionId: s1.data.session.id, allowUnmarked: true });
    await correctRecord(db, {
      sessionId: s1.data.session.id,
      recordId: s1.data.currentRecord.id,
      newStatus: 'A',
      reason: 'Fixed typo',
    });

    // Session 2: CANCELLED (must still appear in sessions for Session Log)
    const s2 = await startSession(db, { classId: cls.id, subjectId: subj.id, sessionDate: '2026-12-23' });
    await cancelSession(db, { sessionId: s2.data.session.id, reason: 'Rain' });

    // Replace roster: deactivate 002 (has history), add 003 (active).
    await upsertRoster(db, {
      classId: cls.id,
      mode: 'replace',
      students: [
        { rollNo: '001', usn: '1RV24CS001', name: 'Active One' },
        { rollNo: '003', usn: '1RV24CS003', name: 'Active New' },
      ],
    });

    // Add & deactivate 004 who NEVER had any session record — should be excluded.
    await upsertRoster(db, {
      classId: cls.id,
      mode: 'merge',
      students: [{ rollNo: '004', usn: '1RV24CS004', name: 'Never Attended' }],
    });
    await upsertRoster(db, {
      classId: cls.id,
      mode: 'replace',
      students: [
        { rollNo: '001', usn: '1RV24CS001', name: 'Active One' },
        { rollNo: '003', usn: '1RV24CS003', name: 'Active New' },
      ],
    });

    // Mismatched semester returns NOT_FOUND.
    const mismatch = await getClassSemesterExportData(db, { classId: cls.id, semesterId: otherSem.id });
    expect(mismatch.ok).toBe(false);
    expect(mismatch.error.code).toBe(ERROR_CODES.NOT_FOUND);

    const exportRes = await getClassSemesterExportData(db, { classId: cls.id, semesterId: sem.id });
    expect(exportRes.ok).toBe(true);
    expect(exportRes.data.meta.className).toBe('CSE-3A');
    expect(exportRes.data.meta.semesterName).toBe('Sem 3');
    expect(exportRes.data.meta.schemaVersion).toBe(1);
    expect(exportRes.data.students.map((s) => s.rollNo)).toEqual(['001', '002', '003']);
    expect(exportRes.data.subjects).toHaveLength(1);
    expect(exportRes.data.sessions).toHaveLength(2);
    expect(exportRes.data.records).toHaveLength(4);
    expect(exportRes.data.events).toHaveLength(1);
  });
});
