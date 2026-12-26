/**
 * Idempotent, versioned SQLite schema migrations tracked via PRAGMA user_version.
 * Every query inside a migration runs on `txn`, never on outer `db`.
 */

export const SCHEMA_VERSION = 1;

export const REQUIRED_TABLES = Object.freeze([
  'academic_years',
  'semesters',
  'classes',
  'subjects',
  'students',
  'attendance_sessions',
  'attendance_records',
  'attendance_actions',
  'attendance_events',
]);

const MIGRATION_V1_SQL = `
  CREATE TABLE IF NOT EXISTS academic_years (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    name_normalized TEXT NOT NULL UNIQUE,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS semesters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    academic_year_id INTEGER NOT NULL REFERENCES academic_years(id),
    name TEXT NOT NULL,
    name_normalized TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    UNIQUE(academic_year_id, name_normalized)
  );

  CREATE TABLE IF NOT EXISTS classes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    semester_id INTEGER NOT NULL REFERENCES semesters(id),
    name TEXT NOT NULL,
    name_normalized TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE(semester_id, name_normalized)
  );

  CREATE TABLE IF NOT EXISTS subjects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    class_id INTEGER NOT NULL REFERENCES classes(id),
    name TEXT NOT NULL,
    code TEXT,
    name_normalized TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    UNIQUE(class_id, name_normalized)
  );

  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    class_id INTEGER NOT NULL REFERENCES classes(id),
    roll_no TEXT NOT NULL,
    usn TEXT NOT NULL,
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(class_id, roll_no),
    UNIQUE(class_id, usn)
  );

  CREATE TABLE IF NOT EXISTS attendance_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    class_id INTEGER NOT NULL REFERENCES classes(id),
    subject_id INTEGER NOT NULL REFERENCES subjects(id),
    session_date TEXT NOT NULL,
    slot_number INTEGER NOT NULL DEFAULT 1,
    period_label TEXT,
    status TEXT NOT NULL CHECK(status IN ('IN_PROGRESS', 'PAUSED', 'REVIEW', 'COMPLETED', 'CANCELLED')),
    current_position INTEGER NOT NULL DEFAULT 0,
    total_students INTEGER NOT NULL,
    started_at TEXT NOT NULL,
    paused_at TEXT,
    submitted_at TEXT,
    cancelled_at TEXT,
    cancel_reason TEXT,
    updated_at TEXT NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_one_unfinished_session
    ON attendance_sessions(class_id, subject_id)
    WHERE status IN ('IN_PROGRESS', 'PAUSED', 'REVIEW');

  CREATE INDEX IF NOT EXISTS idx_sessions_class_subject_date
    ON attendance_sessions(class_id, subject_id, session_date);

  CREATE TABLE IF NOT EXISTS attendance_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL REFERENCES attendance_sessions(id),
    student_id INTEGER NOT NULL REFERENCES students(id),
    roll_no_snapshot TEXT NOT NULL,
    usn_snapshot TEXT NOT NULL,
    name_snapshot TEXT NOT NULL,
    sort_order_snapshot INTEGER NOT NULL,
    status TEXT CHECK(status IN ('P', 'A') OR status IS NULL),
    marked_at TEXT,
    updated_at TEXT NOT NULL,
    UNIQUE(session_id, student_id),
    UNIQUE(session_id, sort_order_snapshot)
  );

  CREATE INDEX IF NOT EXISTS idx_records_student
    ON attendance_records(student_id);

  CREATE TABLE IF NOT EXISTS attendance_actions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL REFERENCES attendance_sessions(id),
    record_id INTEGER NOT NULL REFERENCES attendance_records(id),
    action_type TEXT NOT NULL CHECK(action_type IN ('MARK', 'UNDO', 'CORRECT')),
    previous_status TEXT CHECK(previous_status IN ('P', 'A') OR previous_status IS NULL),
    new_status TEXT CHECK(new_status IN ('P', 'A') OR new_status IS NULL),
    previous_position INTEGER NOT NULL,
    new_position INTEGER NOT NULL,
    reason TEXT,
    is_undone INTEGER NOT NULL DEFAULT 0,
    request_id TEXT,
    created_at TEXT NOT NULL,
    UNIQUE(session_id, request_id)
  );

  CREATE INDEX IF NOT EXISTS idx_actions_session_lookup
    ON attendance_actions(session_id, action_type, is_undone, id);

  CREATE TABLE IF NOT EXISTS attendance_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL REFERENCES attendance_sessions(id),
    record_id INTEGER NOT NULL REFERENCES attendance_records(id),
    student_id INTEGER NOT NULL REFERENCES students(id),
    previous_status TEXT NOT NULL CHECK(previous_status IN ('P', 'A')),
    new_status TEXT CHECK(new_status IN ('P', 'A') OR new_status IS NULL),
    source TEXT NOT NULL CHECK(source IN ('UNDO', 'REVIEW_CORRECT', 'HISTORY_CORRECT')),
    reason TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_events_session
    ON attendance_events(session_id);

  CREATE INDEX IF NOT EXISTS idx_students_class_order
    ON students(class_id, sort_order);
`;

const MIGRATIONS = Object.freeze([
  {
    version: 1,
    up: async (txn) => {
      await txn.execAsync(MIGRATION_V1_SQL);
    },
  },
]);

/**
 * Reads PRAGMA user_version from a database handle.
 * @param {object} db
 * @returns {Promise<number>}
 */
export async function getUserVersion(db) {
  const row = await db.getFirstAsync('PRAGMA user_version;');
  return Number(row?.user_version ?? 0);
}

/**
 * Runs all pending schema migrations safely and idempotently.
 * Rejects databases created by a newer unsupported schema version.
 *
 * @param {object} db
 * @returns {Promise<{ fromVersion: number, toVersion: number, applied: number }>}
 */
export async function runMigrations(db) {
  const fromVersion = await getUserVersion(db);
  if (fromVersion > SCHEMA_VERSION) {
    throw new Error(
      `Database schema version ${fromVersion} is newer than supported version ${SCHEMA_VERSION}.`
    );
  }

  let applied = 0;
  let currentVersion = fromVersion;

  for (const migration of MIGRATIONS) {
    if (migration.version <= currentVersion) {
      continue;
    }
    await db.withExclusiveTransactionAsync(async (txn) => {
      await migration.up(txn);
      await txn.execAsync(`PRAGMA user_version = ${migration.version};`);
    });
    currentVersion = migration.version;
    applied += 1;
  }

  return { fromVersion, toVersion: currentVersion, applied };
}
