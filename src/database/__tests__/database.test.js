import { ERROR_CODES } from '../../contracts';
import { REQUIRED_TABLES, SCHEMA_VERSION, getUserVersion, runMigrations } from '../migrations';
import { listStudents, upsertRoster } from '../roster';
import {
  createAcademicYear,
  createClass,
  createSemester,
  createSubject,
  listAcademicYears,
  listClasses,
  listSemesters,
  listSubjects,
} from '../setup';
import { openTestDatabase } from '../testAdapter';

async function seedClass(db) {
  const year = await createAcademicYear(db, { name: '2026-27' });
  const sem = await createSemester(db, { academicYearId: year.data.id, name: 'Sem 3' });
  const cls = await createClass(db, { semesterId: sem.data.id, name: 'CSE-3A' });
  const subj = await createSubject(db, {
    classId: cls.data.id,
    name: 'Data Structures',
    code: 'CS301',
  });
  return { year: year.data, sem: sem.data, cls: cls.data, subj: subj.data };
}

describe('Member A M2 database layer', () => {
  let db;

  beforeEach(async () => {
    db = openTestDatabase(':memory:');
    await runMigrations(db);
  });

  afterEach(async () => {
    await db.closeAsync();
  });

  it('should migrate an empty database and create all required tables and indexes', async () => {
    expect(await getUserVersion(db)).toBe(SCHEMA_VERSION);

    const tables = await db.getAllAsync(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%';"
    );
    const tableNames = tables.map((t) => t.name);
    for (const required of REQUIRED_TABLES) {
      expect(tableNames).toContain(required);
    }

    const index = await db.getFirstAsync(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_one_unfinished_session';"
    );
    expect(index).not.toBeNull();
  });

  it('should be idempotent when running migrations twice', async () => {
    const seeded = await seedClass(db);
    const secondRun = await runMigrations(db);
    expect(secondRun).toEqual({
      fromVersion: SCHEMA_VERSION,
      toVersion: SCHEMA_VERSION,
      applied: 0,
    });

    const years = await listAcademicYears(db);
    expect(years.ok).toBe(true);
    expect(years.data[0].id).toBe(seeded.year.id);
  });

  it('should reject databases with a newer unsupported schema version', async () => {
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION + 1};`);
    await expect(runMigrations(db)).rejects.toThrow(/newer than supported/);
  });

  it('should enforce foreign keys on every connection', async () => {
    await expect(
      db.runAsync(
        `INSERT INTO classes (semester_id, name, name_normalized, created_at)
         VALUES (9999, 'Ghost', 'ghost', ?);`,
        new Date().toISOString()
      )
    ).rejects.toThrow(/FOREIGN KEY constraint failed/);
  });

  it('should enforce case-insensitive unique setup names and subjects within a class', async () => {
    const { year, sem, cls } = await seedClass(db);

    const dupYear = await createAcademicYear(db, { name: '  2026-27 ' });
    expect(dupYear.ok).toBe(false);
    expect(dupYear.error.code).toBe(ERROR_CODES.DUPLICATE_NAME);

    const dupSem = await createSemester(db, { academicYearId: year.id, name: '  sem 3 ' });
    expect(dupSem.ok).toBe(false);
    expect(dupSem.error.code).toBe(ERROR_CODES.DUPLICATE_NAME);

    const dupCls = await createClass(db, { semesterId: sem.id, name: 'cse-3a' });
    expect(dupCls.ok).toBe(false);
    expect(dupCls.error.code).toBe(ERROR_CODES.DUPLICATE_NAME);

    const dupSubj = await createSubject(db, { classId: cls.id, name: '  data structures ' });
    expect(dupSubj.ok).toBe(false);
    expect(dupSubj.error.code).toBe(ERROR_CODES.DUPLICATE_SUBJECT);

    const otherCls = await createClass(db, { semesterId: sem.id, name: 'CSE-3B' });
    expect(otherCls.ok).toBe(true);
    const sameSubjOtherClass = await createSubject(db, {
      classId: otherCls.data.id,
      name: 'Data Structures',
    });
    expect(sameSubjOtherClass.ok).toBe(true);

    expect((await listSemesters(db, { academicYearId: year.id })).data).toHaveLength(1);
    expect((await listClasses(db, { semesterId: sem.id })).data).toHaveLength(2);
    expect((await listSubjects(db, { classId: cls.id })).data).toHaveLength(1);
  });

  it('should preserve roll number "001" as TEXT and sort naturally', async () => {
    const { cls } = await seedClass(db);

    const res = await upsertRoster(db, {
      classId: cls.id,
      students: [
        { rollNo: '10', usn: '1rv24cs010', name: 'Ten' },
        { rollNo: '002', usn: '1rv24cs002', name: 'Two' },
        { rollNo: '001', usn: '1rv24cs001', name: 'One' },
      ],
    });
    expect(res.ok).toBe(true);
    expect(res.data).toEqual({
      added: 3,
      updated: 0,
      deactivated: 0,
      reactivated: 0,
      totalActive: 3,
    });

    const listed = await listStudents(db, { classId: cls.id });
    expect(listed.ok).toBe(true);
    expect(listed.data.map((s) => s.rollNo)).toEqual(['001', '002', '10']);
    expect(typeof listed.data[0].rollNo).toBe('string');
    expect(listed.data[0].usn).toBe('1RV24CS001');
  });

  it('should reject duplicate roll numbers and duplicate USNs within the same class', async () => {
    const { sem, cls } = await seedClass(db);

    const dupRoll = await upsertRoster(db, {
      classId: cls.id,
      students: [
        { rollNo: '001', usn: '1RV24CS001', name: 'A' },
        { rollNo: '001', usn: '1RV24CS002', name: 'B' },
      ],
    });
    expect(dupRoll.ok).toBe(false);
    expect(dupRoll.error.code).toBe(ERROR_CODES.DUPLICATE_ROLL);

    const dupUsn = await upsertRoster(db, {
      classId: cls.id,
      students: [
        { rollNo: '001', usn: '1rv24cs001', name: 'A' },
        { rollNo: '002', usn: ' 1RV24CS001 ', name: 'B' },
      ],
    });
    expect(dupUsn.ok).toBe(false);
    expect(dupUsn.error.code).toBe(ERROR_CODES.DUPLICATE_USN);

    // Same USN enrolled in a different class MUST succeed.
    await upsertRoster(db, {
      classId: cls.id,
      students: [{ rollNo: '001', usn: '1RV24CS001', name: 'A' }],
    });
    const otherCls = await createClass(db, { semesterId: sem.id, name: 'CSE-4A' });
    const crossClass = await upsertRoster(db, {
      classId: otherCls.data.id,
      students: [{ rollNo: '001', usn: '1RV24CS001', name: 'A' }],
    });
    expect(crossClass.ok).toBe(true);
  });

  it('should deactivate omitted students without losing attendance history and reactivate returning students', async () => {
    const { cls, subj } = await seedClass(db);

    await upsertRoster(db, {
      classId: cls.id,
      students: [
        { rollNo: '001', usn: '1RV24CS001', name: 'Aarav' },
        { rollNo: '002', usn: '1RV24CS002', name: 'Diya' },
      ],
    });

    const studentsBefore = (await listStudents(db, { classId: cls.id })).data;
    const now = new Date().toISOString();
    const sess = await db.runAsync(
      `INSERT INTO attendance_sessions
       (class_id, subject_id, session_date, slot_number, status, current_position, total_students, started_at, updated_at)
       VALUES (?, ?, '2026-12-26', 1, 'COMPLETED', 2, 2, ?, ?);`,
      cls.id,
      subj.id,
      now,
      now
    );
    await db.runAsync(
      `INSERT INTO attendance_records
       (session_id, student_id, roll_no_snapshot, usn_snapshot, name_snapshot, sort_order_snapshot, status, updated_at)
       VALUES (?, ?, '002', '1RV24CS002', 'Diya', 1, 'P', ?);`,
      sess.lastInsertRowId,
      studentsBefore[1].id,
      now
    );

    // Replace roster omitting Diya (002), adding Karthik (003).
    const replaceRes = await upsertRoster(db, {
      classId: cls.id,
      mode: 'replace',
      students: [
        { rollNo: '001', usn: '1RV24CS001', name: 'Aarav Updated' },
        { rollNo: '003', usn: '1RV24CS003', name: 'Karthik' },
      ],
    });
    expect(replaceRes.ok).toBe(true);
    expect(replaceRes.data).toEqual({
      added: 1,
      updated: 1,
      deactivated: 1,
      reactivated: 0,
      totalActive: 2,
    });

    // Historical record for Diya is intact and Diya is inactive (not deleted).
    const activeOnly = (await listStudents(db, { classId: cls.id, includeInactive: false })).data;
    expect(activeOnly.map((s) => s.usn)).toEqual(['1RV24CS001', '1RV24CS003']);

    const withInactive = (await listStudents(db, { classId: cls.id, includeInactive: true })).data;
    const diya = withInactive.find((s) => s.usn === '1RV24CS002');
    expect(diya.isActive).toBe(0);
    expect(diya.rollNo).toBe('002');

    const historyRow = await db.getFirstAsync(
      'SELECT status FROM attendance_records WHERE student_id = ?;',
      diya.id
    );
    expect(historyRow.status).toBe('P');

    // Reactivate Diya later.
    const reactivateRes = await upsertRoster(db, {
      classId: cls.id,
      mode: 'replace',
      students: [
        { rollNo: '001', usn: '1RV24CS001', name: 'Aarav Updated' },
        { rollNo: '002', usn: '1RV24CS002', name: 'Diya' },
        { rollNo: '003', usn: '1RV24CS003', name: 'Karthik' },
      ],
    });
    expect(reactivateRes.data.reactivated).toBe(1);
    expect(reactivateRes.data.totalActive).toBe(3);
  });

  it('should support roll number swaps inside replace/merge without collision', async () => {
    const { cls } = await seedClass(db);
    await upsertRoster(db, {
      classId: cls.id,
      students: [
        { rollNo: '001', usn: '1RV24CS001', name: 'First' },
        { rollNo: '002', usn: '1RV24CS002', name: 'Second' },
      ],
    });

    const swapRes = await upsertRoster(db, {
      classId: cls.id,
      students: [
        { rollNo: '002', usn: '1RV24CS001', name: 'First' },
        { rollNo: '001', usn: '1RV24CS002', name: 'Second' },
      ],
    });
    expect(swapRes.ok).toBe(true);
    const listed = (await listStudents(db, { classId: cls.id })).data;
    expect(listed.map((s) => `${s.rollNo}:${s.usn}`)).toEqual([
      '001:1RV24CS002',
      '002:1RV24CS001',
    ]);
  });

  it('should roll back all roster changes when an error occurs mid-transaction', async () => {
    const { cls } = await seedClass(db);
    const failRes = await upsertRoster(db, {
      classId: cls.id,
      students: [
        { rollNo: '001', usn: '1RV24CS001', name: 'One' },
        { rollNo: '002', usn: '1RV24CS002', name: 'Two' },
      ],
      _onBeforeCommit: async () => {
        throw new Error('Simulated crash mid-save');
      },
    });
    expect(failRes.ok).toBe(false);
    expect(failRes.error.code).toBe(ERROR_CODES.DB_ERROR);

    const listed = await listStudents(db, { classId: cls.id, includeInactive: true });
    expect(listed.data).toHaveLength(0);
  });

  it('should throw when code inside withExclusiveTransactionAsync queries outer db', async () => {
    await expect(
      db.withExclusiveTransactionAsync(async (_txn) => {
        await db.getAllAsync('SELECT * FROM academic_years;');
      })
    ).rejects.toThrow(/outer `db`/);
  });
});
