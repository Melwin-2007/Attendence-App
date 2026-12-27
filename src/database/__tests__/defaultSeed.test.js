import { DEFAULT_SEED, seedDefaultDataIfEmpty } from '../defaultSeed';
import { runMigrations } from '../migrations';
import { listStudents } from '../roster';
import {
  createAcademicYear,
  listAcademicYears,
  listClasses,
  listSemesters,
  listSubjects,
} from '../setup';
import { openTestDatabase } from '../testAdapter';

describe('defaultSeed first-launch SQLite seeding', () => {
  let db;

  beforeEach(async () => {
    db = openTestDatabase(':memory:');
    await runMigrations(db);
  });

  afterEach(async () => {
    await db.closeAsync();
  });

  it('should seed CSE-A(3rd SEM), JAVA, and all 74 students in order on an empty database', async () => {
    const res = await seedDefaultDataIfEmpty(db);
    expect(res).toEqual({ seeded: true, studentCount: 74 });

    const years = (await listAcademicYears(db)).data;
    expect(years.map((y) => y.name)).toEqual([DEFAULT_SEED.academicYear]);

    const sems = (await listSemesters(db, { academicYearId: years[0].id })).data;
    expect(sems.map((s) => s.name)).toEqual([DEFAULT_SEED.semester]);

    const classes = (await listClasses(db, { semesterId: sems[0].id })).data;
    expect(classes.map((c) => c.name)).toEqual(['CSE-A(3rd SEM)']);

    const subjects = (await listSubjects(db, { classId: classes[0].id })).data;
    expect(subjects.map((s) => s.name)).toEqual(['JAVA']);

    const students = (await listStudents(db, { classId: classes[0].id })).data;
    expect(students).toHaveLength(74);
    expect(students[0]).toMatchObject({ rollNo: '001', usn: '2VX25CS001', name: 'Abhijeet M' });
    expect(students[33]).toMatchObject({ rollNo: '035', usn: '2VX25CS035' });
    expect(students[62]).toMatchObject({ rollNo: '133', usn: '2VX25CS133', name: 'Samarth C' });
    expect(students[63]).toMatchObject({ rollNo: 'LE-01', usn: 'LATERAL-01' });
    expect(students[73]).toMatchObject({ rollNo: 'COC-02', usn: 'COC-02' });
  });

  it('should be idempotent and skip seeding when database already has data', async () => {
    const first = await seedDefaultDataIfEmpty(db);
    expect(first.seeded).toBe(true);

    const second = await seedDefaultDataIfEmpty(db);
    expect(second).toEqual({ seeded: false, studentCount: 0 });

    const years = (await listAcademicYears(db)).data;
    expect(years).toHaveLength(1);
  });

  it('should skip seeding on a non-empty database created manually', async () => {
    await createAcademicYear(db, { name: 'Custom 2027' });
    const res = await seedDefaultDataIfEmpty(db);
    expect(res).toEqual({ seeded: false, studentCount: 0 });

    const years = (await listAcademicYears(db)).data;
    expect(years.map((y) => y.name)).toEqual(['Custom 2027']);
  });
});
