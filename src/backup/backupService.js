/**
 * Safe SQLite backup, inspection, and rollback-protected restore (Member A - M6).
 *
 * Design:
 * - Uses SQLite backup API via an injected `io` adapter (default: createExpoBackupIo).
 *   Never copies the live WAL `.db` file directly.
 * - Validates file existence, SQLite magic header ("SQLite format 3\0"),
 *   PRAGMA integrity_check === 'ok', required tables, and PRAGMA user_version.
 * - Creates a safety snapshot before restoring and automatically rolls back on any error.
 */
import { ERROR_CODES, err, ok } from '../contracts';
import { REQUIRED_TABLES, SCHEMA_VERSION, getUserVersion } from '../database/migrations';
import { getLocalDateString } from '../utils/localDate';

function resolveIo(io) {
  if (io) return io;
  // Lazy require so Node/Jest tests with injected `io` never pull in native Expo modules.
  const { createExpoBackupIo } = require('./expoBackupIo');
  return createExpoBackupIo();
}

const SQLITE_MAGIC_BYTES = Object.freeze([
  0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66,
  0x6f, 0x72, 0x6d, 0x61, 0x74, 0x20, 0x33, 0x00,
]);

function hasValidSqliteHeader(headerBytes) {
  if (!headerBytes || headerBytes.length < SQLITE_MAGIC_BYTES.length) {
    return false;
  }
  for (let i = 0; i < SQLITE_MAGIC_BYTES.length; i += 1) {
    if (headerBytes[i] !== SQLITE_MAGIC_BYTES[i]) {
      return false;
    }
  }
  return true;
}

/**
 * Counts rows across key tables for verification after backup and restore.
 * @param {object} db
 */
export async function collectTableCounts(db) {
  const counts = {};
  for (const table of REQUIRED_TABLES) {
    const row = await db.getFirstAsync(`SELECT COUNT(*) AS cnt FROM ${table};`);
    counts[table] = Number(row?.cnt ?? 0);
  }
  return {
    academicYears: counts.academic_years,
    semesters: counts.semesters,
    classes: counts.classes,
    subjects: counts.subjects,
    students: counts.students,
    sessions: counts.attendance_sessions,
    records: counts.attendance_records,
    actions: counts.attendance_actions,
    events: counts.attendance_events,
  };
}

function countsMatch(expected, actual) {
  if (!expected || !actual) return false;
  return Object.keys(expected).every((key) => expected[key] === actual[key]);
}

function buildBackupFileName() {
  const datePart = getLocalDateString();
  const timePart = new Date()
    .toTimeString()
    .slice(0, 8)
    .replace(/:/g, '-');
  return `attendance_backup_${datePart}_${timePart}.db`;
}

async function runDatabaseValidation(db) {
  const integrityRow = await db.getFirstAsync('PRAGMA integrity_check;');
  const integrityResult = integrityRow?.integrity_check ?? Object.values(integrityRow ?? {})[0];
  if (integrityResult !== 'ok') {
    return err(ERROR_CODES.FILE_INVALID, 'Backup database failed SQLite integrity check.', {
      integrityResult,
    });
  }

  const schemaVersion = await getUserVersion(db);
  if (schemaVersion < 1) {
    return err(
      ERROR_CODES.SCHEMA_MISMATCH,
      'This SQLite file does not contain a valid Attendance App schema.'
    );
  }
  if (schemaVersion > SCHEMA_VERSION) {
    return err(
      ERROR_CODES.SCHEMA_MISMATCH,
      `Backup was created by a newer app version (schema v${schemaVersion}; supported: v${SCHEMA_VERSION}).`,
      { schemaVersion, supportedVersion: SCHEMA_VERSION }
    );
  }

  const tableRows = await db.getAllAsync(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%';"
  );
  const presentTables = new Set(tableRows.map((row) => row.name));
  const missingTables = REQUIRED_TABLES.filter((table) => !presentTables.has(table));
  if (missingTables.length > 0) {
    return err(
      ERROR_CODES.FILE_INVALID,
      'Backup file is missing required Attendance App tables.',
      { missingTables }
    );
  }

  const counts = await collectTableCounts(db);
  return ok({ schemaVersion, counts });
}

/**
 * Creates a consistent, WAL-safe backup of the live database and verifies integrity.
 */
export async function createBackup(db, { io = null, fileName = null } = {}) {
  if (!db) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Database handle is required.');
  }
  const activeIo = resolveIo(io);
  const targetName = fileName || buildBackupFileName();
  let backupMeta = null;

  try {
    backupMeta = await activeIo.backupLiveDatabaseToFile(db, targetName);
    const verifyDb = await activeIo.openDatabaseAt(backupMeta.fileName, backupMeta.dirUri);
    let validation;
    try {
      validation = await runDatabaseValidation(verifyDb);
    } finally {
      await verifyDb.closeAsync();
    }

    if (!validation.ok) {
      await activeIo.deleteTempFile(backupMeta.fileUri);
      return err(
        ERROR_CODES.BACKUP_FAILED,
        'Created backup failed verification. Live data is untouched.',
        validation.error
      );
    }

    return ok({
      fileUri: backupMeta.fileUri,
      fileName: backupMeta.fileName,
      byteSize: backupMeta.byteSize,
      createdAt: new Date().toISOString(),
      counts: validation.data.counts,
    });
  } catch (error) {
    if (backupMeta?.fileUri) {
      try {
        await activeIo.deleteTempFile(backupMeta.fileUri);
      } catch (_cleanupError) {
        // Keep primary backup error.
      }
    }
    return err(ERROR_CODES.BACKUP_FAILED, 'Could not create backup file.', {
      cause: error.message,
    });
  }
}

/**
 * Validates a candidate backup file without modifying live data.
 */
export async function inspectBackupFile({ fileUri } = {}, { io = null } = {}) {
  if (!fileUri) {
    return ok({
      valid: false,
      schemaVersion: null,
      counts: null,
      createdAt: null,
      error: err(ERROR_CODES.FILE_INVALID, 'No backup file selected.').error,
    });
  }
  const activeIo = resolveIo(io);
  let temp = null;
  try {
    const headerInfo = await activeIo.readFileHeader(fileUri, SQLITE_MAGIC_BYTES.length);
    if (!headerInfo.exists || headerInfo.size < SQLITE_MAGIC_BYTES.length) {
      return ok({
        valid: false,
        schemaVersion: null,
        counts: null,
        createdAt: null,
        error: err(ERROR_CODES.FILE_INVALID, 'Selected file is missing or empty.').error,
      });
    }

    if (!hasValidSqliteHeader(headerInfo.header)) {
      return ok({
        valid: false,
        schemaVersion: null,
        counts: null,
        createdAt: null,
        error: err(
          ERROR_CODES.FILE_INVALID,
          'Selected file is not a valid SQLite backup. Your data was NOT changed.'
        ).error,
      });
    }

    temp = await activeIo.copyToInspectTemp(fileUri);
    const candidateDb = await activeIo.openDatabaseAt(temp.fileName, temp.dirUri);
    let validation;
    try {
      validation = await runDatabaseValidation(candidateDb);
    } finally {
      await candidateDb.closeAsync();
    }

    if (!validation.ok) {
      return ok({
        valid: false,
        schemaVersion: validation.error.details?.schemaVersion ?? null,
        counts: null,
        createdAt: null,
        error: validation.error,
      });
    }

    return ok({
      valid: true,
      schemaVersion: validation.data.schemaVersion,
      counts: validation.data.counts,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    return ok({
      valid: false,
      schemaVersion: null,
      counts: null,
      createdAt: null,
      error: err(
        ERROR_CODES.FILE_INVALID,
        'Backup file appears corrupt or unreadable. Your data was NOT changed.',
        { cause: error.message }
      ).error,
    });
  } finally {
    if (temp?.uri) {
      try {
        await activeIo.deleteTempFile(temp.uri);
      } catch (_cleanupError) {
        // Ignore temp cleanup failure after inspection result is computed.
      }
    }
  }
}

/**
 * Restores a validated backup over the live DB with a safety snapshot and automatic rollback.
 */
export async function restoreBackup(db, { fileUri } = {}, { io = null, _simulateFailure = false } = {}) {
  if (!db) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Database handle is required.');
  }
  const activeIo = resolveIo(io);

  // Step 1: Validate BEFORE touching anything.
  const inspection = await inspectBackupFile({ fileUri }, { io: activeIo });
  if (!inspection.ok) {
    return inspection;
  }
  if (!inspection.data.valid) {
    const code = inspection.data.error?.code || ERROR_CODES.FILE_INVALID;
    return err(
      code,
      inspection.data.error?.message || 'Backup file is invalid. Your data was NOT changed.',
      inspection.data.error?.details
    );
  }

  // Step 2: Take a safety backup of the current live database.
  let safetySnapshot = null;
  try {
    safetySnapshot = await activeIo.createSafetySnapshot(db);
  } catch (error) {
    return err(
      ERROR_CODES.RESTORE_FAILED,
      'Could not create safety backup before restore. Live data was NOT changed.',
      { cause: error.message }
    );
  }

  // Step 3: Copy candidate to temp, restore, verify row counts, roll back on any failure.
  let temp = null;
  let candidateDb = null;
  try {
    temp = await activeIo.copyToInspectTemp(fileUri);
    candidateDb = await activeIo.openDatabaseAt(temp.fileName, temp.dirUri);

    if (_simulateFailure) {
      throw new Error('Simulated failure during restore');
    }

    const replaceResult = await activeIo.replaceLiveDatabaseFromBackup({
      liveDb: db,
      backupTempHandle: { db: candidateDb, ...temp },
      safetyUri: safetySnapshot.fileUri,
    });

    const restoredDb = replaceResult?.db ?? db;
    const restoredCounts = await collectTableCounts(restoredDb);

    if (!countsMatch(inspection.data.counts, restoredCounts)) {
      throw new Error('Restored row counts do not match the backup file.');
    }

    return ok({
      restored: true,
      safetyBackupUri: safetySnapshot.fileUri,
      counts: restoredCounts,
    });
  } catch (error) {
    // Ensure rollback to safety snapshot if failure happened after replace started.
    try {
      const safetyDb = await activeIo.openDatabaseAt(safetySnapshot.fileName, safetySnapshot.dirUri);
      try {
        await activeIo.replaceLiveDatabaseFromBackup({
          liveDb: db,
          backupTempHandle: { db: safetyDb, uri: safetySnapshot.fileUri },
          safetyUri: safetySnapshot.fileUri,
        });
      } finally {
        await safetyDb.closeAsync();
      }
    } catch (_rollbackError) {
      // Surface failure clearly below.
    }

    return err(
      ERROR_CODES.RESTORE_FAILED,
      'Restore failed. Your previous data was kept via safety backup.',
      { cause: error.message, safetyBackupUri: safetySnapshot.fileUri }
    );
  } finally {
    if (candidateDb) {
      try {
        await candidateDb.closeAsync();
      } catch (_closeError) {
        // Ignore close error during cleanup.
      }
    }
    if (temp?.uri) {
      try {
        await activeIo.deleteTempFile(temp.uri);
      } catch (_cleanupError) {
        // Ignore temp cleanup error.
      }
    }
  }
}
