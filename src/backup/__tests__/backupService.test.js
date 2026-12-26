import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { backup as sqliteBackup } from 'node:sqlite';

import {
  goToReview,
  markStudent,
  startSession,
  submitSession,
} from '../../attendance/engine';
import { ERROR_CODES } from '../../contracts';
import { runMigrations } from '../../database/migrations';
import { upsertRoster } from '../../database/roster';
import {
  createAcademicYear,
  createClass,
  createSemester,
  createSubject,
} from '../../database/setup';
import { openTestDatabase } from '../../database/testAdapter';
import {
  collectTableCounts,
  createBackup,
  inspectBackupFile,
  restoreBackup,
} from '../backupService';

/**
 * File-backed Node backup IO adapter mirroring expoBackupIo.js using node:sqlite's backup() API.
 */
function createNodeBackupIo(workDir) {
  const backupsDir = path.join(workDir, 'backups');
  fs.mkdirSync(backupsDir, { recursive: true });
  const safetyFileName = 'safety_before_restore.db';
  const inspectTempName = 'inspect_candidate.db';

  return {
    async backupLiveDatabaseToFile(liveDb, targetFileName) {
      const targetPath = path.join(backupsDir, targetFileName);
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
      await sqliteBackup(liveDb._raw, targetPath);
      const stat = fs.statSync(targetPath);
      return {
        fileUri: targetPath,
        fileName: targetFileName,
        dirUri: backupsDir,
        byteSize: stat.size,
      };
    },

    async readFileHeader(fileUri, length = 16) {
      if (!fs.existsSync(fileUri)) {
        return { exists: false, size: 0, header: new Uint8Array(0) };
      }
      const buf = fs.readFileSync(fileUri);
      return {
        exists: true,
        size: buf.byteLength,
        header: new Uint8Array(buf.subarray(0, length)),
      };
    },

    async copyToInspectTemp(sourceUri) {
      const tempPath = path.join(workDir, inspectTempName);
      fs.copyFileSync(sourceUri, tempPath);
      return {
        uri: tempPath,
        dirUri: workDir,
        fileName: inspectTempName,
      };
    },

    async openDatabaseAt(fileName, dirUri = backupsDir) {
      return openTestDatabase(path.join(dirUri, fileName), { applyPragmas: false });
    },

    async deleteTempFile(fileUri) {
      if (fs.existsSync(fileUri)) {
        fs.unlinkSync(fileUri);
      }
    },

    async createSafetySnapshot(liveDb) {
      return this.backupLiveDatabaseToFile(liveDb, safetyFileName);
    },

    async replaceLiveDatabaseFromBackup({ liveDb, backupTempHandle }) {
      const sourcePath = backupTempHandle.uri;
      const livePath = liveDb._filePath;
      // Restore by reading backup pages into a fresh temp DB and copying via SQLite backup API.
      const srcDb = backupTempHandle.db._raw;
      await sqliteBackup(srcDb, livePath);
      await liveDb.execAsync('PRAGMA foreign_keys = ON;');
      return { db: liveDb };
    },
  };
}

function openTrackedFileDb(filePath) {
  const db = openTestDatabase(filePath);
  db._filePath = filePath;
  return db;
}

describe('Member A M6 backup and restore', () => {
  let workDir;
  let liveDbPath;
  let db;
  let io;

  beforeEach(async () => {
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'attendance-m6-'));
    liveDbPath = path.join(workDir, 'live.db');
    db = openTrackedFileDb(liveDbPath);
    io = createNodeBackupIo(workDir);
    await runMigrations(db);
  });

  afterEach(async () => {
    await db.closeAsync();
    fs.rmSync(workDir, { recursive: true, force: true });
  });

  it('should back up, add a session, restore, and match original counts and records exactly', async () => {
    const year = (await createAcademicYear(db, { name: '2026-27' })).data;
    const sem = (await createSemester(db, { academicYearId: year.id, name: 'Sem 3' })).data;
    const cls = (await createClass(db, { semesterId: sem.id, name: 'CSE-3A' })).data;
    const subj = (await createSubject(db, { classId: cls.id, name: 'OS' })).data;
    await upsertRoster(db, {
      classId: cls.id,
      students: [
        { rollNo: '001', usn: '1RV24CS001', name: 'One' },
        { rollNo: '002', usn: '1RV24CS002', name: 'Two' },
      ],
    });

    const s1 = await startSession(db, { classId: cls.id, subjectId: subj.id, sessionDate: '2026-12-20' });
    await markStudent(db, { sessionId: s1.data.session.id, recordId: s1.data.currentRecord.id, status: 'P', expectedPosition: 0 });
    await goToReview(db, { sessionId: s1.data.session.id });
    await submitSession(db, { sessionId: s1.data.session.id, allowUnmarked: true });

    const originalCounts = await collectTableCounts(db);
    const backup = await createBackup(db, { io, fileName: 'snap.db' });
    expect(backup.ok).toBe(true);
    expect(backup.data.counts).toEqual(originalCounts);

    // Add a second session AFTER the backup.
    const s2 = await startSession(db, { classId: cls.id, subjectId: subj.id, sessionDate: '2026-12-21' });
    await markStudent(db, { sessionId: s2.data.session.id, recordId: s2.data.currentRecord.id, status: 'A', expectedPosition: 0 });
    expect((await collectTableCounts(db)).sessions).toBe(2);

    // Inspect + restore backup.
    const inspection = await inspectBackupFile({ fileUri: backup.data.fileUri }, { io });
    expect(inspection.ok).toBe(true);
    expect(inspection.data.valid).toBe(true);
    expect(inspection.data.counts).toEqual(originalCounts);

    const restore = await restoreBackup(db, { fileUri: backup.data.fileUri }, { io });
    expect(restore.ok).toBe(true);
    expect(restore.data.restored).toBe(true);
    expect(restore.data.counts).toEqual(originalCounts);

    const sessionsAfter = await db.getAllAsync('SELECT session_date, status FROM attendance_sessions;');
    expect(sessionsAfter).toHaveLength(1);
    expect(sessionsAfter[0].session_date).toBe('2026-12-20');
  });

  it('should reject a random non-SQLite file and leave live data untouched', async () => {
    const year = (await createAcademicYear(db, { name: '2026-27' })).data;
    const randomFile = path.join(workDir, 'not_a_backup.db');
    fs.writeFileSync(randomFile, 'hello this is definitely not a sqlite database');

    const inspection = await inspectBackupFile({ fileUri: randomFile }, { io });
    expect(inspection.ok).toBe(true);
    expect(inspection.data.valid).toBe(false);
    expect(inspection.data.error.code).toBe(ERROR_CODES.FILE_INVALID);

    const restore = await restoreBackup(db, { fileUri: randomFile }, { io });
    expect(restore.ok).toBe(false);
    expect(restore.error.code).toBe(ERROR_CODES.FILE_INVALID);

    const liveYear = await db.getFirstAsync('SELECT id FROM academic_years WHERE id = ?;', year.id);
    expect(liveYear.id).toBe(year.id);
  });

  it('should reject a SQLite file with a newer schema version', async () => {
    const futureDbPath = path.join(workDir, 'future.db');
    const futureDb = openTestDatabase(futureDbPath);
    await runMigrations(futureDb);
    await futureDb.execAsync('PRAGMA user_version = 99;');
    await futureDb.closeAsync();

    const inspection = await inspectBackupFile({ fileUri: futureDbPath }, { io });
    expect(inspection.ok).toBe(true);
    expect(inspection.data.valid).toBe(false);
    expect(inspection.data.error.code).toBe(ERROR_CODES.SCHEMA_MISMATCH);
  });

  it('should roll back safely when a failure occurs during restore', async () => {
    const year = (await createAcademicYear(db, { name: '2026-27' })).data;
    const backup = await createBackup(db, { io, fileName: 'good.db' });
    expect(backup.ok).toBe(true);

    // Add a newer record that must remain intact when restore fails.
    await createAcademicYear(db, { name: '2027-28' });

    const failedRestore = await restoreBackup(
      db,
      { fileUri: backup.data.fileUri },
      { io, _simulateFailure: true }
    );
    expect(failedRestore.ok).toBe(false);
    expect(failedRestore.error.code).toBe(ERROR_CODES.RESTORE_FAILED);

    const years = await db.getAllAsync('SELECT name FROM academic_years ORDER BY name ASC;');
    expect(years.map((y) => y.name)).toEqual(['2026-27', '2027-28']);
    expect(year.name).toBe('2026-27');
  });
});
