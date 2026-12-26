# Project rules

Offline Android attendance app built with Expo SDK 58 and JavaScript only (.js/.jsx).
No TypeScript (.ts/.tsx). No Java.
Read docs/SPEC.md. Where this file and docs/SPEC.md disagree, THIS FILE WINS.

## Working rules
- The user cannot read code well. Explain plans, risks, and test results in simple English.
- Always plan first. Edit only the folders owned by the member named in the prompt.
- Never change src/contracts.js without explicit confirmation that A, B, and C all agreed.
- Never claim something works without running it. Show the actual command and test output.
- Never delete, skip, or weaken a test to make it pass.
- No servers, no login, no analytics, no network calls at runtime.
- Use `npx expo install` for Expo packages. Ask before installing any other package.
- Always return the standard result shape from src/contracts.js: `{ ok: true, data }` or `{ ok: false, error: { code, message, details } }`. No silent catches.

## Expo SDK 58 API rules (CRITICAL)
- Do NOT import `expo-file-system/legacy`. Use the modern object-oriented API: `import { File, Directory, Paths } from 'expo-file-system'`.
  - Use `Paths.document` (persistent) and `Paths.cache` (temporary).
  - Use `new File(dir, name)`, `file.exists`, `file.size`, `file.uri`, `await file.write(bytesOrString)` (async in SDK 58; use `file.writeSync(...)` if synchronous is explicitly required), `await file.bytes()`, `file.move(dest)`, `file.copy(dest)`, `file.delete()`, and `file.digest()` (do NOT use deprecated `file.md5`).
- For ExcelJS on React Native/Hermes:
  - Keep `global.Buffer = Buffer` and minimal `global.process` at the very top of `index.js` before any other imports.
  - Never use Node `fs` or streaming `workbook.xlsx.write(...)`. Always use `workbook.xlsx.writeBuffer()`.
- For `expo-sqlite`:
  - Do NOT use removed libSQL APIs (`syncLibSQL()`, `libSQLOptions`).
  - Set `PRAGMA foreign_keys = ON;`, `PRAGMA journal_mode = WAL;`, `PRAGMA busy_timeout = 5000;` on EVERY database connection (including reopened connections after restore).
  - Use `withExclusiveTransactionAsync(async (txn) => { ... })` and execute EVERY query inside it on `txn`, never on `db`.
  - Never copy the live `.db` file directly for backup (WAL may hold uncommitted frames). Use `SQLite.backupDatabaseAsync()` (preferred for local snapshots) or `db.serializeAsync()` (for small byte exports).
- Check official Expo SDK 58 docs if unsure about any API signature.

## Database rules
- Track schema version with `PRAGMA user_version`. Migrations must be idempotent and safe to re-run.
- `roll_no` is `TEXT` (preserves leading zeros like `001`). Sort order uses `sort_order INTEGER` computed via natural alphanumeric sort (`src/utils/naturalSort.js`).
- `usn` is normalized (`trim().toUpperCase()`) and unique within a class: `UNIQUE(class_id, usn)` and `UNIQUE(class_id, roll_no)`.
  (Do NOT make `usn` globally unique across all classes, so the same student can be enrolled across semesters/years.)
- `subject` names are unique within a class (case-insensitive trimmed check + `UNIQUE(class_id, name_normalized)`).
- Session status enum: `IN_PROGRESS`, `PAUSED`, `REVIEW`, `COMPLETED`, `CANCELLED`. No row means not started.
- Enforce at most ONE unfinished session per `(class_id, subject_id)` with a partial unique index where `status IN ('IN_PROGRESS', 'PAUSED', 'REVIEW')`.
- Store `current_position` (0-based index into ordered session records). Never assume roll numbers are consecutive.
- Starting a session creates one `attendance_records` row per active student with `status = NULL`, plus snapshots: `roll_no_snapshot`, `usn_snapshot`, `name_snapshot`, `sort_order_snapshot`.
- `attendance_actions` persists the undo stack so Undo survives app restarts and phone reboots.
- `attendance_events` is append-only and logs ONLY changes to an already marked status (`P -> A`, `A -> P`, `P -> NULL` via undo, `A -> NULL` via undo). `NULL -> P` or `NULL -> A` initial marks do NOT write to `attendance_events`.
- Never hard-delete students with session history; set `is_active = 0`.
- `session_date` is ALWAYS the phone's local date (`YYYY-MM-DD`) via `src/utils/localDate.js`. NEVER use `new Date().toISOString().slice(0, 10)`.
- Database functions must accept the `db` object as their first argument so Jest tests run on Node's built-in `node:sqlite` (`DatabaseSync`) through `src/database/testAdapter.js`.

## Attendance rules
- `NULL` is NEVER treated as Absent.
- Attendance percent = `P / (P + A) * 100`, **COMPLETED sessions only**. Show blank (`null` / empty cell / `—`) if `P + A === 0`.
- Every press/tap acts once: UI uses a synchronous in-flight ref lock AND disables buttons while saving; DB verifies session state and expected record position/status inside an exclusive transaction.
- Submitting with any `NULL` (unmarked) student requires explicit confirmation and keeps unmarked students as `NULL`.
- Correcting a `COMPLETED` session requires a non-empty `reason` and logs an `attendance_events` row.

## Excel & backup rules
- Use ExcelJS for reading and writing `.xlsx`.
- Two sessions of the same subject on the same date MUST get separate columns (disambiguated by session number/time).
- Sheet names: max 31 characters, strip `\ / ? * [ ] :`, trim whitespace/apostrophes, never duplicate (append `_2`, `_3` safely while staying <= 31 chars).
- Keep `roll_no` and `usn` as text (`numFmt = '@'`, string value).
- Prevent Excel formula injection: any string text cell starting with `=`, `+`, `-`, `@`, `\t`, or `\r` must be written safely as literal text (never evaluated as a formula).
- Atomic export: write to a temporary file, verify it exists, is non-empty, and can be reopened by ExcelJS, then replace the target file. Clean up temp file on error. Keep old export intact on failure.
- Backup/Restore: validate file exists, SQLite header magic bytes, `PRAGMA integrity_check === 'ok'`, required tables exist, and `PRAGMA user_version <= SUPPORTED_SCHEMA_VERSION`. Make a safety snapshot of current live DB before replacing, remove stale `-wal`/`-shm` sidecars after closing DB cleanly, reopen with all PRAGMAs, and roll back to the safety snapshot on any failure.

## UI & accessibility rules
- Meet WCAG AA contrast (at least 4.5:1 for normal text, 3:1 for large text).
- Touch targets at least 48x48dp; Present and Absent buttons in RollCall must be very large and well-separated to prevent mis-taps.
- Support Android system large font scaling without clipping critical roll numbers, names, or buttons.
- Every async screen must implement loading, empty, and error states.
- Android hardware back button during RollCall must warn before leaving or auto-pause safely.
