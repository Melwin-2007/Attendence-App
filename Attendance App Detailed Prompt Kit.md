# Attendance App: Detailed Antigravity Prompt Kit

**Team of 3 · Offline Android · Expo SDK 58 · JavaScript (`.js`/`.jsx`) · 26 December 2026**

This is the upgraded, self-contained companion to `Attendance App Antigravity Prompt Kit.md`. It leaves the original file untouched and adds everything needed to execute M0–M7 without guesswork: a copy-paste `AGENTS.md`, a canonical default `docs/SPEC.md`, exact `src/contracts.js` signatures, Expo SDK 58 API rules, a `node:sqlite` test adapter contract, step-by-step prompts for every member and integration handoff, automated test matrices, phone test tables, release upgrade testing, and a 10-prompt recovery toolkit.

---

## 1. Quick Start & Team Operating Manual

### Core Rules
- **Language:** JavaScript only (`.js`/`.jsx`). No TypeScript (`.ts`/`.tsx`), no Java.
- **SDK:** Stay on **Expo SDK 58** (latest stable as of Dec 2026). Do not upgrade to SDK 59 beta.
- **Offline first:** No backend servers, no login, no analytics, no network calls at runtime.
- **Milestone order:** Complete M0 → M7 in order. Do not start the next milestone until **all three members** pass the current milestone's exit gate.
- **Antigravity workflow:** Paste **one prompt at a time** in **Planning mode**. Read the plan in simple English, then approve. Never type `"fix it"` when something breaks — use Section 16.
- **Evidence rule:** No task is done until tests actually ran and passed with real output shown.

### Complete Ownership Matrix

Never ask your agent to edit files outside your owned paths unless the prompt explicitly grants a one-time exception.

| Owner | Responsibility | Owned Paths |
| --- | --- | --- |
| **A: Data** | SQLite schema, migrations, setup/roster queries, attendance state machine, recovery/history, stats, backup/restore, `node:sqlite` test adapter | `src/database/**`, `src/attendance/**`, `src/backup/**` |
| **B: Excel** | Document picker wrapper, `.xlsx` import parsing/mapping/validation, pure workbook data builders, ExcelJS writer & formula sanitizer, test fixtures & 500×60 benchmark | `src/students/**`, `src/excel/**`, `scripts/**` |
| **C: Screens** | Navigation, all screens & shared UI components, `App.js`, `src/services.js` wiring (during integration steps only), `app.json`, `eas.json`, APK build | `src/screens/**`, `src/components/**`, `src/navigation/**`, `App.js`, `app.json`, `eas.json` |
| **Shared (Frozen after M1)** | Interface contracts, in-memory fakes, entry shim, shared pure utils, Jest config, project rules | `src/contracts.js`, `src/fakes.js`, `src/services.js`, `src/utils/**`, `index.js`, `jest.config.js`, `package.json`, `AGENTS.md`, `docs/SPEC.md` |

> **Shared file rule:** Changes to `src/contracts.js` require explicit agreement from A, B, and C. Changes to `package.json` require notifying the team so everyone runs `npm install` after pulling `main`.

### Merge Order Every Milestone
1. **Member A** merges first (data contracts & implementations).
2. **Member B** merges second (Excel import/export).
3. **Member C** merges third (UI + `src/services.js` integration).
4. Everyone switches to `main`, pulls, runs `npm install`, runs `npm test`, and verifies the phone test table.

---

## 2. Architecture & Dependency Flow

```mermaid
flowchart TD
  subgraph UI["Member C: Screens & Components"]
    Screens["Home | Setup | Import | RollCall | Review | History | Export"]
    Nav["src/navigation/"]
  end

  subgraph Shared["Shared Contract Layer (Frozen after M1)"]
    Services["src/services.js (Single Import Point for UI)"]
    Contracts["src/contracts.js"]
    Fakes["src/fakes.js (Fallback M1-M6)"]
    Utils["src/utils/ (localDate, naturalSort, errors)"]
  end

  subgraph Data["Member A: Data Layer"]
    DB["src/database/ (schema, migrations, setup, roster, adapter)"]
    Att["src/attendance/ (state machine, undo, history, stats)"]
    Backup["src/backup/ (backupDatabaseAsync, validate, rollback)"]
  end

  subgraph Excel["Member B: Excel Layer"]
    Students["src/students/ (picker, parser, mapper, validator)"]
    XLSX["src/excel/ (builders, writer, sanitizer, verify)"]
    Scripts["scripts/ (fixtures & 500x60 stress test)"]
  end

  Screens --> Services
  Nav --> Screens
  Services -.-> Fakes
  Services --> DB
  Services --> Att
  Services --> Backup
  Services --> Students
  Services --> XLSX
  DB --> Contracts
  Att --> Contracts
  Backup --> Contracts
  Students --> Contracts
  XLSX --> Contracts
  Att --> DB
  Backup --> DB
  DB --> Utils
  Att --> Utils
  Students --> Utils
  XLSX --> Utils
```

---

## 3. Canonical `AGENTS.md` (Copy to Repo Root in M0)

Copy this verbatim into `AGENTS.md` at the repository root. Antigravity reads it automatically on every task.

```markdown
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
  - Use `new File(dir, name)`, `file.exists`, `file.size`, `file.uri`, `await file.write(bytesOrString)` (async in SDK 58; use `file.writeSync(...)` if synchronous is needed), `await file.bytes()`, `file.move(dest)`, `file.copy(dest)`, `file.delete()`, and `file.digest()` (do NOT use deprecated `file.md5`).
- For ExcelJS on React Native/Hermes:
  - Load `global.Buffer = Buffer` at the very top of `index.js` before any other imports.
  - Never use Node `fs` or streaming `workbook.xlsx.write(...)`. Always use `workbook.xlsx.writeBuffer()`.
- For `expo-sqlite`:
  - Do NOT use removed libSQL APIs (`syncLibSQL()`, `libSQLOptions`).
  - Set `PRAGMA foreign_keys = ON;`, `PRAGMA journal_mode = WAL;`, `PRAGMA busy_timeout = 5000;` on EVERY database connection (including reopened connections after restore).
  - Use `withExclusiveTransactionAsync(async (txn) => { ... })` and execute EVERY query inside it on `txn`, never on `db`.
  - Never copy the live `.db` file directly for backup (WAL may hold uncommitted frames). Use `SQLite.backupDatabaseAsync()` (preferred for local snapshots) or `db.serializeAsync()` (for small byte exports).
- Check official Expo SDK 58 docs if unsure about any API signature.

## Database rules
- Track schema version with `PRAGMA user_version`. Migrations must be idempotent and safe to re-run.
- `roll_no` is `TEXT` (preserves leading zeros like `001`). Sort order uses `sort_order INTEGER` computed via natural alphanumeric sort.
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
- Sheet names: max 31 characters, strip `\ / ? * [ ] :`, trim whitespace/apostrophes, never duplicate (append `_2`, `_3` safely while staying ≤ 31 chars).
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
```

---

## 4. Canonical Default `docs/SPEC.md` (Copy to Repo Root in M0)

> Since you do not have `docs/SPEC.md` yet, paste this into `docs/SPEC.md` as the working baseline. Every assumption you may later customize is marked **`[VERIFY AGAINST SPEC.md]`**.

```markdown
# Attendance App Specification (Canonical Baseline)

Items marked [VERIFY AGAINST SPEC.md] are sensible defaults that the team can adjust before starting M1.

## 1. Purpose & Constraints
- Single-teacher, offline-only Android app for taking fast classroom attendance.
- Target class sizes: 10–500 students per class; 60+ sessions per semester.
- No cloud sync, no authentication, no internet required after APK install.
- Target interactions: <100ms UI response on RollCall tap; <200ms typical DB query.

## 2. Database Schema (PRAGMA user_version = 1)

### 2.1 academic_years
| Column | Type | Rules |
| --- | --- | --- |
| id | INTEGER PRIMARY KEY AUTOINCREMENT | |
| name | TEXT NOT NULL | e.g., `2026-27` (trimmed) |
| name_normalized | TEXT NOT NULL UNIQUE | `trim().toLowerCase()` |
| is_active | INTEGER NOT NULL DEFAULT 1 | `0` or `1` |
| created_at | TEXT NOT NULL | ISO UTC timestamp (audit only) |

### 2.2 semesters
| Column | Type | Rules |
| --- | --- | --- |
| id | INTEGER PRIMARY KEY AUTOINCREMENT | |
| academic_year_id | INTEGER NOT NULL REFERENCES academic_years(id) | |
| name | TEXT NOT NULL | e.g., `Sem 3`, `Odd 2026` |
| name_normalized | TEXT NOT NULL | `trim().toLowerCase()` |
| sort_order | INTEGER NOT NULL DEFAULT 0 | |
| created_at | TEXT NOT NULL | |
| UNIQUE | (academic_year_id, name_normalized) | |

### 2.3 classes
| Column | Type | Rules |
| --- | --- | --- |
| id | INTEGER PRIMARY KEY AUTOINCREMENT | |
| semester_id | INTEGER NOT NULL REFERENCES semesters(id) | |
| name | TEXT NOT NULL | e.g., `CSE-3A` |
| name_normalized | TEXT NOT NULL | `trim().toLowerCase()` |
| created_at | TEXT NOT NULL | |
| UNIQUE | (semester_id, name_normalized) | |

### 2.4 subjects
| Column | Type | Rules |
| --- | --- | --- |
| id | INTEGER PRIMARY KEY AUTOINCREMENT | |
| class_id | INTEGER NOT NULL REFERENCES classes(id) | |
| name | TEXT NOT NULL | e.g., `Data Structures` |
| code | TEXT | Optional, e.g., `CS301` [VERIFY AGAINST SPEC.md] |
| name_normalized | TEXT NOT NULL | `trim().toLowerCase()` |
| is_active | INTEGER NOT NULL DEFAULT 1 | |
| created_at | TEXT NOT NULL | |
| UNIQUE | (class_id, name_normalized) | |

### 2.5 students
| Column | Type | Rules |
| --- | --- | --- |
| id | INTEGER PRIMARY KEY AUTOINCREMENT | |
| class_id | INTEGER NOT NULL REFERENCES classes(id) | |
| roll_no | TEXT NOT NULL | Keeps leading zeros, e.g., `001` |
| usn | TEXT NOT NULL | Normalized uppercase, trimmed |
| name | TEXT NOT NULL | Trimmed |
| sort_order | INTEGER NOT NULL | 0-based natural sort position |
| is_active | INTEGER NOT NULL DEFAULT 1 | Never hard-delete with history |
| created_at | TEXT NOT NULL | |
| updated_at | TEXT NOT NULL | |
| UNIQUE | (class_id, roll_no) | |
| UNIQUE | (class_id, usn) | Allows same student across classes/semesters |

### 2.6 attendance_sessions
| Column | Type | Rules |
| --- | --- | --- |
| id | INTEGER PRIMARY KEY AUTOINCREMENT | |
| class_id | INTEGER NOT NULL REFERENCES classes(id) | |
| subject_id | INTEGER NOT NULL REFERENCES subjects(id) | |
| session_date | TEXT NOT NULL | Local `YYYY-MM-DD` (NOT UTC) |
| slot_number | INTEGER NOT NULL DEFAULT 1 | Increments for 2nd/3rd session same day |
| period_label | TEXT | Optional note, e.g., `Period 2` [VERIFY AGAINST SPEC.md] |
| status | TEXT NOT NULL CHECK(status IN ('IN_PROGRESS','PAUSED','REVIEW','COMPLETED','CANCELLED')) | |
| current_position | INTEGER NOT NULL DEFAULT 0 | 0-based index into ordered records |
| total_students | INTEGER NOT NULL | Count of snapshot rows |
| started_at | TEXT NOT NULL | ISO timestamp |
| paused_at | TEXT | Nullable |
| submitted_at | TEXT | Nullable |
| cancelled_at | TEXT | Nullable |
| cancel_reason | TEXT | Nullable |
| updated_at | TEXT NOT NULL | |

**Required index:**
`CREATE UNIQUE INDEX idx_one_unfinished_session ON attendance_sessions(class_id, subject_id) WHERE status IN ('IN_PROGRESS', 'PAUSED', 'REVIEW');`

### 2.7 attendance_records
| Column | Type | Rules |
| --- | --- | --- |
| id | INTEGER PRIMARY KEY AUTOINCREMENT | |
| session_id | INTEGER NOT NULL REFERENCES attendance_sessions(id) | |
| student_id | INTEGER NOT NULL REFERENCES students(id) | |
| roll_no_snapshot | TEXT NOT NULL | Frozen at session start |
| usn_snapshot | TEXT NOT NULL | Frozen at session start |
| name_snapshot | TEXT NOT NULL | Frozen at session start |
| sort_order_snapshot | INTEGER NOT NULL | Frozen order for roll call |
| status | TEXT CHECK(status IN ('P','A') OR status IS NULL) | `NULL` = unmarked, NEVER Absent |
| marked_at | TEXT | Nullable |
| updated_at | TEXT NOT NULL | |
| UNIQUE | (session_id, student_id) | |
| UNIQUE | (session_id, sort_order_snapshot) | |

### 2.8 attendance_actions (persistent undo stack)
| Column | Type | Rules |
| --- | --- | --- |
| id | INTEGER PRIMARY KEY AUTOINCREMENT | |
| session_id | INTEGER NOT NULL REFERENCES attendance_sessions(id) | |
| record_id | INTEGER NOT NULL REFERENCES attendance_records(id) | |
| action_type | TEXT NOT NULL CHECK(action_type IN ('MARK','UNDO','CORRECT')) | |
| previous_status | TEXT CHECK(previous_status IN ('P','A') OR previous_status IS NULL) | |
| new_status | TEXT CHECK(new_status IN ('P','A') OR new_status IS NULL) | |
| previous_position | INTEGER NOT NULL | Restored on Undo |
| new_position | INTEGER NOT NULL | |
| reason | TEXT | Required for `CORRECT` on `COMPLETED` |
| is_undone | INTEGER NOT NULL DEFAULT 0 | `1` once undone |
| request_id | TEXT | Optional client tap ID for idempotency |
| created_at | TEXT NOT NULL | |
| UNIQUE | (session_id, request_id) | SQLite permits multiple `NULL`s |

### 2.9 attendance_events (append-only audit log)
| Column | Type | Rules |
| --- | --- | --- |
| id | INTEGER PRIMARY KEY AUTOINCREMENT | |
| session_id | INTEGER NOT NULL REFERENCES attendance_sessions(id) | |
| record_id | INTEGER NOT NULL REFERENCES attendance_records(id) | |
| student_id | INTEGER NOT NULL REFERENCES students(id) | |
| previous_status | TEXT NOT NULL CHECK(previous_status IN ('P','A')) | Only already-marked statuses |
| new_status | TEXT CHECK(new_status IN ('P','A') OR new_status IS NULL) | `NULL` allowed when undoing |
| source | TEXT NOT NULL CHECK(source IN ('UNDO','REVIEW_CORRECT','HISTORY_CORRECT')) | |
| reason | TEXT | Required for `HISTORY_CORRECT` |
| created_at | TEXT NOT NULL | |

## 3. Excel Export Workbook Layout [VERIFY AGAINST SPEC.md]

One workbook per **Class + Semester** export. Filename: `<Class>_<Semester>_Attendance_<YYYY-MM-DD>.xlsx` (sanitized).

1. **README**
   - App name, Class, Semester, Academic Year, export timestamp (local), schema version.
   - Colour legend: Green = Present (`P`), Red = Absent (`A`), Blank = Unmarked (`NULL`).
   - Formula note: `% = P / (P + A)`; blank if `P + A = 0`; only `COMPLETED` sessions included.
   - Sheet directory.
2. **Student Master**
   - Columns: `Roll No` (text `@`), `USN` (text `@`), `Name` (text), `Status` (`Active` / `Inactive`), `Sort Order`.
   - Includes inactive students who have attendance history.
   - Frozen header row + auto-filter.
3. **One Sheet per Subject** (sanitized sheet name, max 31 chars, unique)
   - Fixed columns: `Roll No` (text `@`), `USN` (text `@`), `Name` (text), `Status` (`Active`/`Inactive`).
   - Dynamic columns: One column per `COMPLETED` session ordered by `(session_date, slot_number, id)`.
     Header format: `YYYY-MM-DD` (if only 1 session that day) or `YYYY-MM-DD (S1)` / `YYYY-MM-DD (S2)` (if 2+ sessions that day).
   - Trailing formula columns: `Present`, `Absent`, `Total Marked`, `Percentage` (`=IF(total=0,"",present/total)` with Excel **cached `result` value** precomputed and `numFmt: '0.0%'`).
   - Colours: `P` soft green fill (`#D9EAD3`), `A` soft red fill (`#F4CCCC`), unmarked blank white.
   - Freeze panes: header row + `Roll No`, `USN`, `Name` columns (`xSplit: 3, ySplit: 1`).
   - Auto-filter on header row. Landscape print setup, fit to 1 page wide, repeat header row.
4. **Summary**
   - Columns: `Roll No`, `USN`, `Name`, `Status`, one `%` column per Subject (linked/computed with cached result), `Overall Present`, `Overall Absent`, `Overall %`.
   - Frozen header + first 3 columns, auto-filter, landscape print setup.
5. **Session Log**
   - One row per session (ALL statuses: `COMPLETED`, `CANCELLED`, `IN_PROGRESS`, `PAUSED`, `REVIEW` for full transparency).
   - Columns: `Session ID`, `Subject`, `Date`, `Slot`, `Status`, `Present`, `Absent`, `Unmarked`, `Total`, `Started At`, `Submitted At`, `Cancel Reason`.
6. **Change Log**
   - Append-only dump of `attendance_events`.
   - Columns: `Event ID`, `Date`, `Subject`, `Session ID`, `Roll No`, `USN`, `Student Name`, `From`, `To`, `Source`, `Reason`, `Changed At`.

## 4. Attendance Session State Machine

| From Status | Action | To Status | Rules |
| --- | --- | --- | --- |
| *(none)* | `startSession` | `IN_PROGRESS` | Fails if unfinished session exists for `(class_id, subject_id)`. Creates snapshot rows for active students. |
| `IN_PROGRESS` | `markStudent` | `IN_PROGRESS` or `REVIEW` | Saves mark + increments `current_position` in one txn. Moves to `REVIEW` after last student. |
| `IN_PROGRESS` / `REVIEW` | `undoLastAction` | `IN_PROGRESS` | Reverts last non-undone `MARK` action, restores `current_position`, writes `attendance_events` since `previous_status` or current status was marked (`P`/`A` → `NULL`). |
| `IN_PROGRESS` | `pauseSession` | `PAUSED` | Safe stop; persists `paused_at`. |
| `PAUSED` | `resumeSession` | `IN_PROGRESS` | Resumes at saved `current_position`. |
| `IN_PROGRESS` / `PAUSED` | `goToReview` | `REVIEW` | Optional jump to Review screen anytime. |
| `REVIEW` | `correctRecord` | `REVIEW` | Changes `P ↔ A` or `NULL → P/A`. Logs `attendance_events` only if changing from `P`/`A`. |
| `REVIEW` | `submitSession` | `COMPLETED` | If any student is `NULL`, requires `allowUnmarked: true` (after explicit confirmation). Unmarked stays `NULL`. |
| `IN_PROGRESS` / `PAUSED` / `REVIEW` | `cancelSession` | `CANCELLED` | Keeps rows for audit; excluded from percentages and subject sheets. |
| `COMPLETED` | `correctRecord` | `COMPLETED` | Requires non-empty `reason`. Always logs `attendance_events` (`source: 'HISTORY_CORRECT'`). |

## 5. Screens
1. **Home** — Unfinished session recovery banner (if any), quick start roll call, navigation tiles (Setup, Import, History, Export).
2. **Setup** — Manage Academic Years, Semesters, Classes, Subjects.
3. **Import** — Select class, pick `.xlsx`, column mapping fallback, preview table with row-numbered errors, explicit confirm (and extra warning if class already has a roster).
4. **RollCall** — Large Roll No, Name, USN, progress (`25 of 100`), very large well-separated `Present` and `Absent` buttons, `Undo`, `Pause`, `Review`, safe Android back handling.
5. **Review** — Counts (`Present`, `Absent`, `Unmarked`), filter tabs (`Unmarked`, `Absent`, `All`), tap to correct, `Submit` (with extra confirmation if unmarked > 0), `Cancel Session`.
6. **History** — Filter by class/subject, per-subject percentages, session list, session detail with correction + required reason, change log view.
7. **Export** — Select class & semester, `Export Excel` + progress/status/Share button, `Backup Data`, `Restore Data` (double confirmation + external storage reminder).
```

---

## 5. Canonical Contract & Adapter Reference (`src/contracts.js`)

Member C creates `src/contracts.js` in M1 following these exact signatures. **All methods are `async` and return a typed result object** (never silently swallow errors):

```js
// Standard return envelope
// Success: { ok: true, data: <payload> }
// Failure: { ok: false, error: { code: 'UPPER_SNAKE', message: 'Plain English', details?: any } }

// Common error codes:
// VALIDATION_ERROR, NOT_FOUND, DUPLICATE_ROLL, DUPLICATE_USN, DUPLICATE_SUBJECT,
// UNFINISHED_SESSION_EXISTS, INVALID_STATE, DOUBLE_TAP_REJECTED, REASON_REQUIRED,
// UNMARKED_CONFIRMATION_REQUIRED, FILE_INVALID, FILE_ENCRYPTED, SCHEMA_MISMATCH,
// STORAGE_FULL, EXPORT_FAILED, BACKUP_FAILED, RESTORE_FAILED, DB_ERROR
```

### Contract Groups (Complete Method List)

| Group | Method Signature | Returns (`data`) | Owner |
| --- | --- | --- | --- |
| **Setup** | `createAcademicYear({ name })` | `{ id, name, isActive, createdAt }` | A |
| | `listAcademicYears()` | `Array<AcademicYear>` | A |
| | `createSemester({ academicYearId, name })` | `{ id, academicYearId, name, sortOrder, createdAt }` | A |
| | `listSemesters({ academicYearId })` | `Array<Semester>` | A |
| | `createClass({ semesterId, name })` | `{ id, semesterId, name, createdAt }` | A |
| | `listClasses({ semesterId })` | `Array<Class>` | A |
| | `createSubject({ classId, name, code })` | `{ id, classId, name, code, isActive, createdAt }` | A |
| | `listSubjects({ classId })` | `Array<Subject>` | A |
| **Roster** | `listStudents({ classId, includeInactive })` | `Array<Student>` (ordered by `sortOrder`) | A |
| | `upsertRoster({ classId, students, mode })` | `{ added, updated, deactivated, reactivated, totalActive }` (`mode: 'replace' \| 'merge'`) | A |
| **Import** | `pickExcelFile()` | `{ uri, name, size }` or `{ cancelled: true }` | B |
| | `previewStudentImport({ fileUri, classId, columnMapping })` | `{ validRows, errors, detectedMapping, needsManualMapping, existingRosterCount, warnings }` | B |
| | `confirmStudentImport({ classId, validRows, mode })` | `{ added, updated, deactivated, reactivated, totalActive }` (calls A's `upsertRoster`) | B |
| **Attendance** | `startSession({ classId, subjectId, sessionDate, periodLabel })` | `{ session, currentRecord, counts }` | A |
| | `getSessionState({ sessionId })` | `{ session, currentRecord, records, counts, canUndo }` | A |
| | `markStudent({ sessionId, recordId, status, expectedPosition, requestId })` | `{ session, currentRecord, counts, canUndo }` | A |
| | `undoLastAction({ sessionId })` | `{ session, currentRecord, counts, undoneRecord, canUndo }` | A |
| | `pauseSession({ sessionId })` | `{ session }` | A |
| | `resumeSession({ sessionId })` | `{ session, currentRecord, counts, canUndo }` | A |
| | `goToReview({ sessionId })` | `{ session, records, counts, canUndo }` | A |
| | `correctRecord({ sessionId, recordId, newStatus, reason, source })` | `{ record, event, counts }` | A |
| | `submitSession({ sessionId, allowUnmarked })` | `{ session, counts }` | A |
| | `cancelSession({ sessionId, reason })` | `{ session }` | A |
| **Recovery & History** | `findUnfinishedSessions()` | `Array<{ session, className, subjectName, counts }>` | A |
| | `listSessionHistory({ classId, subjectId, includeCancelled })` | `Array<SessionSummary>` | A |
| | `getStudentPercentages({ classId, subjectId })` | `Array<{ studentId, rollNo, usn, name, isActive, present, absent, percentage }>` | A |
| | `getChangeLog({ sessionId, classId, subjectId })` | `Array<AttendanceEvent>` | A |
| **Export** | `getClassSemesterExportData({ classId, semesterId })` | `{ meta, students, subjects, sessions, records, events }` | A |
| | `exportClassSemesterWorkbook({ classId, semesterId })` | `{ fileUri, fileName, byteSize, sheetNames }` | B |
| | `shareFile({ fileUri, mimeType, dialogTitle })` | `{ shared: true }` | B |
| **Backup** | `createBackup()` | `{ fileUri, fileName, byteSize, createdAt, counts }` | A |
| | `inspectBackupFile({ fileUri })` | `{ valid, schemaVersion, counts, createdAt, error? }` | A |
| | `restoreBackup({ fileUri })` | `{ restored: true, safetyBackupUri, counts }` | A |

### `node:sqlite` Test Adapter Interface (`src/database/testAdapter.js`)

Jest runs on Node.js 22.13+ where `node:sqlite` provides synchronous `DatabaseSync`. Member A wraps it so database functions see the exact same async API as `expo-sqlite`:

```js
// Methods exposed by testAdapter (matching expo-sqlite's SQLiteDatabase)
// - execAsync(sql)
// - runAsync(sql, ...params)        -> { lastInsertRowId, changes }
// - getFirstAsync(sql, ...params)   -> row object | null
// - getAllAsync(sql, ...params)     -> array of row objects
// - withExclusiveTransactionAsync(fn) -> runs BEGIN EXCLUSIVE; awaits fn(txn); COMMIT; or ROLLBACK on throw
// - closeAsync()
// Note: txn rejects calls to db inside callback in tests to catch accidental non-txn queries!
```

> **Tip:** Node 22.13+ does not require `--experimental-sqlite`, though it may print `ExperimentalWarning: SQLite is an experimental feature`. Add `NODE_OPTIONS=--disable-warning=ExperimentalWarning` or run Jest with `node --disable-warning=ExperimentalWarning ./node_modules/jest/bin/jest.js` if desired.

---

## 6. Git Routine Prompts (Everyone, Every Milestone)

### 6.1 Start a Milestone Branch
```text
Switch to main, pull the latest code, run npm install, and create a new branch named <member>-m<number> (for example: a-m2).
Confirm `git status` is clean. Do not change any files yet. Tell me in simple English if anything conflicts or fails.
```

### 6.2 Checkpoint Commit (Mid-Milestone)
```text
Run my unit tests only. If there are no new failures in my folders, create a local checkpoint commit with message "wip(<member>-m<number>): <short summary>". Do not push or open a PR yet.
```

### 6.3 Commit, Push & Prepare PR
```text
1. Run `npm test` and show the full summary output.
2. Run `git status` and `git diff --stat`.
3. Verify EVERY modified file is inside my owned folders for this milestone. If any file is outside my folders, STOP and list it.
4. If all tests pass and ownership is clean, commit my changes with a clear message, push the branch to origin, and give me the link to open a pull request. Do NOT merge it.
5. List every file changed with a one-line plain-English summary.
```

### 6.4 Post-Merge Sync (After A → B → C Merge)
```text
Switch to main, pull the latest code, run npm install, and run `npm test`. Tell me in simple English whether everything passed and if any new packages were added.
```

### 6.5 Contract Change Proposal (Only If Truly Needed)
```text
I think we need a change to src/contracts.js. Do NOT edit it yet.
Explain in plain English:
1. What needs to change and why.
2. Which existing functions, screens, or tests for Members A, B, and C would be affected.
3. The exact proposed signature before and after.
Wait for me to confirm all three members agreed.
```

---

## 7. M0: Setup, Dependencies & Project Rules

**Prerequisites:** All three laptops have Node.js LTS (≥ 22.13), Git, Android Studio (with Android SDK + platform-tools), and Antigravity. All three Android phones have **Developer options** and **USB debugging** enabled.

### 7.1 Member C — Create Repo & Install All Shared Dependencies

Run manually in terminal (one time):

```bash
npx create-expo-app@latest attendance --template blank
cd attendance
npx expo install expo-dev-client expo-sqlite expo-file-system expo-document-picker expo-sharing
npx expo install @react-navigation/native @react-navigation/native-stack react-native-screens react-native-safe-area-context
npm install exceljs buffer readable-stream process
npx expo install --save-dev jest-expo jest @testing-library/react-native
npx expo run:android
```

> If prompted for SDK version, choose **58** (SDK 59 is beta). Verify `node -v` is ≥ 22.13.0.

### 7.2 Member C — M0 Bootstrap Prompt

Paste into Antigravity (after creating the repo and copying `AGENTS.md` + `docs/SPEC.md` from Sections 3 and 4):

```text
Read AGENTS.md and docs/SPEC.md. I am Member C doing the M0 project bootstrap (shared root files allowed in M0 only).
1. Inspect package.json and verify we are on Expo SDK 58 with JavaScript only (no TypeScript config, no .ts/.tsx files).
2. Create or update `index.js` so `global.Buffer = Buffer` (from 'buffer') and minimal `global.process` polyfill are loaded BEFORE any other import (needed for ExcelJS on Hermes). Keep Expo's `registerRootComponent(App)`.
3. Create `src/utils/localDate.js` with pure helpers:
   - `getLocalDateString(date = new Date())` returning `YYYY-MM-DD` in the device's LOCAL timezone (never toISOString).
   - `getLocalTimestamp(date = new Date())` returning local display string.
4. Create `src/utils/naturalSort.js` with `compareRollNo(a, b)` that sorts `"001"`, `"002"`, `"010"`, `"10A"` naturally while preserving text.
5. Create `jest.config.js` using `jest-expo`, plus add `"test": "jest"` to `package.json`.
6. Write unit tests in `src/utils/__tests__/` covering:
   - local date near midnight IST (+05:30) does NOT shift to previous UTC day,
   - natural roll sorting (`001` < `002` < `2`? verify stable tie-break, `9` < `10`, `10A` < `10B`).
7. Run `npm test` and `npx expo-doctor`. Report any warnings in simple English.
```

### 7.3 Members A & B — Onboarding Prompt
```text
Clone the repo (or pull main), run `node -v`, `npm install`, `npm test`, and `npx expo-doctor`.
Verify `.js` only and check AGENTS.md exists. Do NOT modify any code files.
Explain in plain English if anything is missing before I run `npx expo run:android`.
```

### M0 Phone & Laptop Test Table

| Check | Expected | A | B | C |
| --- | --- | --- | --- | --- |
| `node -v` | `>= 22.13.0` | [ ] | [ ] | [ ] |
| `npx expo-doctor` | No critical failures | [ ] | [ ] | [ ] |
| `npm test` | `localDate` & `naturalSort` tests pass | [ ] | [ ] | [ ] |
| `npx expo run:android` | Starter app opens on physical Android phone | [ ] | [ ] | [ ] |
| `git pull` on `main` | Clean pull, no conflicts | [ ] | [ ] | [ ] |

---

## 8. M1: Shared Skeleton, Contracts & Fakes

**Prerequisite:** M0 passed by A, B, and C. **Do M1 together on C's laptop** and merge before anyone starts M2.

### Member C (Shared Skeleton) Prompt

```text
Read AGENTS.md and docs/SPEC.md. We are Member C creating the M1 shared skeleton, so you may create all project folders and shared skeleton files.
1. Create the folder structure using .js/.jsx files only:
   src/database/, src/attendance/, src/backup/, src/students/, src/excel/, scripts/,
   src/screens/, src/components/, src/navigation/.
   Add a minimal `index.js` barrel comment file only if needed (no TODO stubs or dead code).
2. Create `src/contracts.js` defining:
   - The standard result helpers `ok(data)` and `err(code, message, details)`.
   - All error code constants (`ERROR_CODES`).
   - Status enums (`SESSION_STATUS`, `ATTENDANCE_STATUS`, `EVENT_SOURCE`, `ACTION_TYPE`).
   - Documented JSDoc signatures and example payloads for EVERY method in the contract list:
     Setup (create/list academic year, semester, class, subject),
     Roster (listStudents, upsertRoster),
     Import (pickExcelFile, previewStudentImport, confirmStudentImport),
     Attendance (startSession, getSessionState, markStudent, undoLastAction, pauseSession, resumeSession, goToReview, correctRecord, submitSession, cancelSession),
     Recovery & History (findUnfinishedSessions, listSessionHistory, getStudentPercentages, getChangeLog),
     Export (getClassSemesterExportData, exportClassSemesterWorkbook, shareFile),
     Backup (createBackup, inspectBackupFile, restoreBackup).
   - Export `CONTRACT_METHODS` array listing every required function name.
3. Create `src/fakes.js` implementing EVERY method in `CONTRACT_METHODS` in memory with realistic seed data:
   - 1 academic year, 1 semester, 1 class, 2 subjects, and 10 fake students including roll numbers `"001"` through `"010"`.
   - Real in-memory state transitions matching AGENTS.md (NULL never treated as Absent, % = P/(P+A) completed only, undo works, events logged only on already-marked changes).
4. Create `src/services.js` — the ONLY file screens import services from. Export all functions from `src/fakes.js` for now.
5. Set up React Navigation native stack in `src/navigation/AppNavigator.js` and wire `App.js` with SafeAreaProvider and these 7 navigable placeholder screens in `src/screens/`:
   Home, Setup, Import, RollCall, Review, History, Export.
   Home should have simple buttons to navigate to every other screen.
6. Write tests in `src/__tests__/contracts.test.js`:
   - Every name in `CONTRACT_METHODS` exists as a function on `fakes.js` and `services.js`.
   - Smoke test calling setup + startSession + mark + undo + submit on fakes returns `{ ok: true, data }`.
7. Run `npm test`.
Explain `src/contracts.js` to our 3-person team in plain English (one line per function).
```

### M1 Automated Test Matrix

| Test | Expected |
| --- | --- |
| `CONTRACT_METHODS` completeness on `fakes.js` | Every contract function exists and is a `function` |
| `CONTRACT_METHODS` completeness on `services.js` | Every contract function exists and is a `function` |
| Basic fake flow (`start → mark → undo → submit`) | Returns `{ ok: true }`, status transitions match spec |

### M1 Phone Test Table

| Do this | Expected | Pass |
| --- | --- | --- |
| Open app on Android phone | Home screen renders with no red/yellow errors | [ ] |
| Tap each navigation button | Setup, Import, RollCall, Review, History, Export all open and back works | [ ] |
| Team review of plain-English contracts | A, B, and C all agree `src/contracts.js` is frozen | [ ] |

**Exit Gate:** M1 merged to `main`. `src/contracts.js` is now **frozen**.

---

## 9. M2: Database, Student Import & Setup UI

**Prerequisite:** M1 merged. All three members run Section 6.1 to create `a-m2`, `b-m2`, `c-m2`.

### 9.1 Member A — Database, Schema, Migrations, Setup & Roster

```text
Read AGENTS.md, docs/SPEC.md, and src/contracts.js. I am Member A.
Edit ONLY `src/database/**`. Do not touch `src/contracts.js`, `src/services.js`, or other members' folders.

Build:
1. `src/database/testAdapter.js`: async wrapper around Node's built-in `node:sqlite` (`DatabaseSync`) implementing `execAsync`, `runAsync`, `getFirstAsync`, `getAllAsync`, `withExclusiveTransactionAsync` (real `BEGIN EXCLUSIVE` / `COMMIT` / `ROLLBACK`), and `closeAsync`. Throw immediately if code inside `withExclusiveTransactionAsync` queries the outer `db` instead of `txn`.
2. `src/database/connection.js`: opens the real `expo-sqlite` database (`attendance.db`), applies `PRAGMA foreign_keys = ON;`, `PRAGMA journal_mode = WAL;`, `PRAGMA busy_timeout = 5000;`, and runs migrations. Provide a helper `initDatabase(db)` so both real SQLite and `testAdapter` run the exact same setup.
3. `src/database/migrations.js`: versioned schema using `PRAGMA user_version` (`SCHEMA_VERSION = 1`). Create all tables and indexes from `docs/SPEC.md` section 2, including the partial unique index `idx_one_unfinished_session`. Must be idempotent when run twice.
4. `src/database/setup.js`: implement Setup contract functions (`createAcademicYear`, `listAcademicYears`, `createSemester`, `listSemesters`, `createClass`, `listClasses`, `createSubject`, `listSubjects`). Every function takes `db` as its first argument. Enforce normalized unique names (case-insensitive trim). Return `{ ok, data }` / `{ ok: false, error }`.
5. `src/database/roster.js`: implement `listStudents` and `upsertRoster` (both taking `db` first).
   - Store `roll_no` as TEXT (keep `"001"`).
   - Normalize `usn` (`trim().toUpperCase()`).
   - Recompute `sort_order` via `src/utils/naturalSort.js`.
   - `mode: 'replace'`: deactivate missing students (`is_active = 0`) if they have history (or always deactivate, never hard-delete); reactivate returning students (`is_active = 1`) matched by `usn` or `roll_no`; update changed names/rolls safely without breaking FKs.
   - `mode: 'merge'`: add new, update existing, keep omitted active.
   - Wrap the entire `upsertRoster` in `withExclusiveTransactionAsync` using `txn` only.

Write Jest tests in `src/database/__tests__/`:
- Migration on empty `:memory:` DB sets `user_version = 1` and creates all tables + indexes.
- Running migration twice succeeds with no errors and no data loss.
- Foreign keys enforced (inserting class with invalid `semester_id` fails).
- Duplicate `roll_no` in same class rejected with `DUPLICATE_ROLL`.
- Duplicate `usn` in same class rejected with `DUPLICATE_USN`; same `usn` in a DIFFERENT class succeeds.
- Duplicate subject name in same class (case/whitespace variant) rejected with `DUPLICATE_SUBJECT`.
- Roll number `"001"` stays exact text `"001"`, not `1`.
- Roster update (`replace`) keeps old student row with `is_active = 0` when they have attendance history, reactivates returning student cleanly, and recomputes `sort_order`.
- Calling `db` directly inside `withExclusiveTransactionAsync` fails the test adapter guard.
- A simulated error halfway through `upsertRoster` rolls back ALL rows.

Run `npm test` and show full output.
```

### 9.2 Member B — Step 1: ExcelJS on Android Risk Check

```text
Read AGENTS.md and src/contracts.js. I am Member B.
Edit ONLY `src/excel/**`, `src/students/**`, and `scripts/**`.

BEFORE building student import, run an ExcelJS Hermes risk check:
1. Create `src/excel/smokeTest.js` with `runExcelSmokeTest()` that:
   - Creates a workbook in ExcelJS with a frozen header row (`views: [{ state: 'frozen', ySplit: 1 }]`) and a coloured cell (`#D9EAD3`), plus roll `"001"` as text.
   - Writes it via `workbook.xlsx.writeBuffer()` (NO Node streams/fs).
   - Saves it to `Paths.cache` using `expo-file-system` (`File`, `Paths` — NO `/legacy`).
   - Reads the bytes back from disk with `await file.bytes()`, loads it back into a new ExcelJS Workbook, and checks: cell value is `"001"` (string), fill colour preserved, `views[0].ySplit === 1`.
   - Returns `{ ok: true, data: { uri, byteSize, checks } }` or `{ ok: false, error }`.
2. Write a Jest test for the buffer round-trip part.
3. Give me a short 3-line request I can paste to Member C to add a temporary "Test ExcelJS" button on Home so I can verify on a real Android phone.
If ExcelJS fails on Android/Hermes, STOP immediately and explain the error in simple English. Do NOT switch libraries without asking.
```

**Handoff prompt for Member C (temporary risk-check button):**
```text
I am Member C. Temporarily add one small "Test ExcelJS (TEMP)" button on the Home screen that calls `runExcelSmokeTest()` from Member B's `src/excel/smokeTest.js` and shows the pass/fail result in an Alert. We will remove it in M7 (or right after M2 passes).
```

### 9.3 Member B — Step 2: Student Import & Test Fixture Scripts

*(Proceed only after ExcelJS smoke test passes on a real Android phone.)*

```text
Read AGENTS.md, docs/SPEC.md, and src/contracts.js. I am Member B.
Edit ONLY `src/students/**`, `src/excel/**`, and `scripts/**`.

Build:
1. `src/students/filePicker.js`: implements `pickExcelFile()` using `expo-document-picker` (copyToCacheDirectory safe for Android content:// URIs). Rejects cancelled pick cleanly with `{ ok: true, data: { cancelled: true } }`.
2. `src/students/parseWorkbook.js`: reads `.xlsx` bytes via `expo-file-system` (`File`, `Paths` — NO `/legacy`) + ExcelJS `workbook.xlsx.load(bytes)`.
   - Never crash on empty file, non-xlsx file, corrupted zip, or password-protected file — return typed errors (`FILE_INVALID`, `FILE_ENCRYPTED`).
   - Auto-detect header row (skip leading blank/title rows) and match columns fuzzily:
     Roll: `roll`, `roll no`, `roll_no`, `rollno`, `sl`, `sr no`
     USN: `usn`, `reg no`, `registration no`, `id`, `student id`, `university id`
     Name: `name`, `student name`, `full name`
   - If confidence is low, return `needsManualMapping: true` with column headers so the UI can let the user map columns manually.
3. `src/students/validateImport.js`: pure validator returning `{ validRows, errors, warnings }`:
   - Keeps `roll_no` as TEXT (if Excel stored numeric `1`, convert safely; warn if leading zeros may have been stripped by Excel).
   - Normalizes `usn` (`trim().toUpperCase()`), trims spaces around all fields, skips fully blank rows.
   - Row-numbered errors (Excel 1-based row number!) for: missing roll, missing USN, missing name, duplicate roll in file, duplicate USN in file.
   - Gap in roll numbers (e.g., 1, 2, 4) is a **WARNING**, NOT an error.
4. `src/students/importService.js`: implements `previewStudentImport` and `confirmStudentImport`. `previewStudentImport` saves NOTHING to the DB. `confirmStudentImport` delegates to Member A's `upsertRoster` function (accepting `upsertRosterFn` via injection so tests run cleanly without DB coupling).
5. `scripts/generateImportFixtures.js` (runnable with `node scripts/generateImportFixtures.js`): generates into `scripts/fixtures/`:
   - `students_100.xlsx` (100 valid students, roll `"001"`–`"100"` as text).
   - `students_500.xlsx` (500 valid students, `"001"`–`"500"` as text).
   - `students_bad.xlsx` (duplicate roll, duplicate USN, empty name, missing roll, missing USN, and a gap in roll numbers).

Write Jest tests in `src/students/__tests__/`:
- Valid 100 and 500 fixtures import with 0 errors and preserve `"001"` as text.
- Bad fixture reports every exact Excel row number error + roll-gap warning, and `confirmStudentImport` is NOT called on preview.
- Manual column mapping override works.
- `confirmStudentImport` invokes `upsertRosterFn` with normalized rows and returns its summary.
Run the fixture generator and `npm test`. Show output.
```

### 9.4 Member C — Home, Setup & Import Screens

```text
Read AGENTS.md, docs/SPEC.md, and src/contracts.js. I am Member C.
Edit ONLY `src/screens/**`, `src/components/**`, and `src/navigation/**`.
Import data/actions ONLY from `src/services.js`.

Build:
1. Shared UI components in `src/components/`: `LoadingState`, `EmptyState`, `ErrorBanner`, `PrimaryButton` (min 48dp height, disabled/busy spinner state, WCAG AA contrast), `ConfirmModal`.
2. `HomeScreen`: clean dashboard showing buttons for Quick Roll Call (placeholder route to RollCall for M2), Setup, Import, History, Export.
3. `SetupScreen`: create & list Academic Year → Semester → Class → Subject in hierarchical order with clear empty/loading/error states and inline validation errors.
4. `ImportScreen`:
   - Select target Class (from Setup).
   - Pick `.xlsx` file button → calls `pickExcelFile()` then `previewStudentImport()`.
   - If `needsManualMapping`, show simple dropdown/picker rows to map Roll No, USN, and Name columns, then re-preview.
   - Show preview summary: valid count, warning list (e.g. roll gap), error list **with exact row numbers**.
   - Confirm button disabled when `validRows.length === 0` or while `errors.length > 0` (explain why in plain English).
   - If `existingRosterCount > 0`, require explicit confirmation modal explaining whether you are merging or replacing and that students with history will be kept inactive rather than deleted.
   - Show clear success summary (added, updated, deactivated, reactivated).

Write component tests with `@testing-library/react-native` in `src/screens/__tests__/ImportScreen.test.js`:
- Renders row-numbered error list clearly.
- Confirm button is disabled when errors exist or valid count is 0.
- Confirm button is enabled when valid rows > 0 and errors === 0.
- Shows extra confirmation warning when `existingRosterCount > 0`.
- Shows loading and error states cleanly.
Run `npm test` and show output.
```

### 9.5 Integration Prompt (Member C, after A and B merge to `main`)

```text
I am Member C integrating M2. Pull main first.
1. Update `src/services.js` to replace the fake Setup, Roster, and Student Import functions with Member A's real `src/database/*` functions (bound to the real initialized `db` from `connection.js`) and Member B's real `src/students/*` functions (passing A's `upsertRoster` into `confirmStudentImport`).
2. Keep fakes ONLY for Attendance, Recovery/History, Export, and Backup.
3. Ensure `App.js` initializes the SQLite database before rendering screens (show a clean loading/error state if DB init fails).
4. Update `src/__tests__/contracts.test.js` if needed so it still verifies every `CONTRACT_METHODS` key is exported on `services.js`.
5. Run `npm test` and tell me in simple English exactly what to tap on the phone to test M2.
```

### M2 Phone Test Table

| Do this | Expected | Pass |
| --- | --- | --- |
| Tap `Test ExcelJS (TEMP)` | Alert shows pass: `"001"` string, frozen row, colour preserved | [ ] |
| Create Year → Semester → Class → Subject | Saved and visible; duplicate name rejected cleanly | [ ] |
| Import `students_100.xlsx` | 100 students saved in roll order; `"001"` shows as `001` | [ ] |
| Create new class, import `students_500.xlsx` | 500 students saved, no freeze or crash | [ ] |
| Import `students_bad.xlsx` | Every error listed with exact Excel row number; gap shown as warning; Confirm disabled; nothing saved | [ ] |
| Force-close and reopen app | Year, Semester, Class, Subject, and all students still present | [ ] |

**Exit Gate:** A, B, C merged; all M2 Jest tests + phone tests pass.

---

## 10. M3: Roll Call State Machine & Pure Excel Builders

**Prerequisite:** M2 merged and passed. Create `a-m3`, `b-m3`, `c-m3`.

### 10.1 Member A — Attendance State Machine

```text
Read AGENTS.md, docs/SPEC.md, and src/contracts.js. I am Member A.
Edit ONLY `src/attendance/**` (and read-only import from `src/database/**`).

Build `src/attendance/engine.js` implementing:
`startSession`, `getSessionState`, `markStudent`, `undoLastAction`, `pauseSession`, `resumeSession`, `goToReview`, `correctRecord`, `submitSession`, `cancelSession`.
Every function receives `db` as its first argument.

Rules to enforce strictly:
- `startSession`: use `getLocalDateString()` if `sessionDate` omitted. Reject if an unfinished session exists for `(class_id, subject_id)`. Inside `withExclusiveTransactionAsync` (on `txn`), create session (`IN_PROGRESS`, `current_position = 0`) and one `attendance_records` row per **active** student with `status = NULL` and frozen roll/usn/name/sort_order snapshots. Compute `slot_number` (1, 2, ... for same class/subject/date).
- `markStudent`: accept `{ sessionId, recordId, status ('P'|'A'), expectedPosition, requestId }`. Inside `withExclusiveTransactionAsync`:
  - Reject if session not `IN_PROGRESS`.
  - Reject if record doesn't belong to session.
  - Reject duplicate/stale tap (`DOUBLE_TAP_REJECTED`) if `current_position !== expectedPosition` OR record already marked (unless corrected via `correctRecord`).
  - Save status + `marked_at`, insert `attendance_actions` (`action_type: 'MARK'`), advance `current_position` (or switch status to `REVIEW` after the last student).
  - Do NOT insert into `attendance_events` for initial `NULL -> P/A`.
- `undoLastAction`: find latest non-undone `MARK` action in `attendance_actions` for the session. Revert record to `previous_status`, restore `current_position` to `previous_position`, set `is_undone = 1`, set session status to `IN_PROGRESS` (even if it was in `REVIEW`!). Log `attendance_events` (`source: 'UNDO'`) because changing an already marked status (`P`/`A` -> `NULL`).
- `pauseSession`: `IN_PROGRESS -> PAUSED`. `resumeSession`: `PAUSED -> IN_PROGRESS`.
- `goToReview`: `IN_PROGRESS|PAUSED -> REVIEW`.
- `correctRecord`:
  - If `REVIEW`: allow changing `NULL -> P/A` (no event) or `P <-> A` (logs event `source: 'REVIEW_CORRECT'`).
  - If `COMPLETED`: require non-empty `reason` (`REASON_REQUIRED`), always log event `source: 'HISTORY_CORRECT'`.
  - Reject if `CANCELLED`.
- `submitSession`: only from `REVIEW`. If any record has `status IS NULL` and `!allowUnmarked`, return `UNMARKED_CONFIRMATION_REQUIRED` with unmarked count. Otherwise set `COMPLETED` leaving unmarked rows `NULL`.
- `cancelSession`: only from `IN_PROGRESS|PAUSED|REVIEW`. Set `CANCELLED` + `cancel_reason`.

Write comprehensive Jest tests in `src/attendance/__tests__/engine.test.js` using `testAdapter`:
- Mark 100 students sequentially; counts equal 100; automatically transitions to `REVIEW`.
- Double call with same `expectedPosition` marks ONCE; second call returns `DOUBLE_TAP_REJECTED`.
- Non-consecutive roll numbers (`"001"`, `"005"`, `"012"`) advance cleanly via `current_position`.
- Undo 5 times in a row (including undoing from `REVIEW` back to `IN_PROGRESS` at student 100) restores status `NULL` and exact `current_position`, and writes `attendance_events` rows.
- Initial `NULL -> P` writes 0 `attendance_events` rows; `P -> A` correction writes 1 event row.
- Correcting a `COMPLETED` session without reason returns `REASON_REQUIRED`; with reason updates record and logs event.
- Rejects marking on `PAUSED`, `REVIEW`, `COMPLETED`, `CANCELLED` sessions and rejects student outside the session.
- Submitting with 2 unmarked students fails without `allowUnmarked: true`, succeeds with `allowUnmarked: true`, and leaves those 2 as `NULL`.
- Starting a second session while one is unfinished returns `UNFINISHED_SESSION_EXISTS`.
- Cancelling a session allows starting a new session for the same class/subject.
- Simulated failure halfway through `markStudent` leaves neither record status nor `current_position` changed.
Run `npm test` and show output.
```

### 10.2 Member B — Pure Workbook Data Builders (No File Writing Yet)

```text
Read AGENTS.md, docs/SPEC.md section 3, and src/contracts.js. I am Member B.
Edit ONLY `src/excel/**`.

Build pure transformation functions in `src/excel/workbookData.js` (NO ExcelJS writing yet, NO file I/O):
Input: `{ meta, students, subjects, sessions, records, events }`.
Output structured plain JS objects ready for M5 ExcelJS rendering:
1. `buildSubjectMatrix({ subject, students, sessions, records })`:
   - Uses ONLY `COMPLETED` sessions for that subject, ordered by `(session_date, slot_number, id)`.
   - Two sessions on the same date get two separate column headers: `YYYY-MM-DD (S1)` and `YYYY-MM-DD (S2)`.
   - Includes inactive students ONLY if they have at least one record in any `COMPLETED` session (or active students always).
   - Computes per-student `present`, `absent`, `totalMarked`, `percentage` (`P / (P + A) * 100`, or `null` if `P + A === 0`). Never treats `NULL` as `A`.
2. `buildSummarySheet({ students, subjectMatrices })`:
   - Per-student percentages for each subject + overall `present`, `absent`, `percentage` (`null` when 0).
3. `buildSessionLog({ subjects, sessions, records })`:
   - Includes ALL statuses (`COMPLETED`, `CANCELLED`, `IN_PROGRESS`, `PAUSED`, `REVIEW`) with P/A/Unmarked counts.
4. `buildChangeLog({ subjects, sessions, students, events })`:
   - Ordered chronologically with roll/usn/name, from, to, source, reason, changed_at.
5. `sanitizeSheetName(rawName, usedNames)`:
   - Strips `\ / ? * [ ] :`, trims spaces and leading/trailing apostrophes, limits to 31 chars, deduplicates with `_2`, `_3` while staying `<= 31` chars.
6. `safeTextCellValue(value)`:
   - Flags/sanitizes Excel formula injection triggers (`=`, `+`, `-`, `@`, `\t`, `\r`) and returns exact text formatting metadata.

Write Jest tests in `src/excel/__tests__/workbookData.test.js` with fixed sample data:
- 27 Present and 3 Absent gives `90` (90.0%).
- `NULL` stays `null` (blank), never counted as Absent.
- `CANCELLED`, `IN_PROGRESS`, `PAUSED`, `REVIEW` sessions excluded from matrix and summary, included in Session Log.
- Two `COMPLETED` sessions on the same day produce 2 separate columns (`(S1)` and `(S2)`).
- Student with 0 marked sessions gives `percentage: null` (no `NaN`, no divide-by-zero).
- Inactive student with historical records appears; inactive student with zero history excluded if specified.
- `sanitizeSheetName` handles names > 31 chars, invalid chars `A/B:C*D?E[F]`, and two long names colliding after truncation.
- `safeTextCellValue` flags `=SUM(A1:A2)`, `+1`, `-cmd`, `@evil`.
Run `npm test` and show output.
```

### 10.3 Member C — RollCall & Review Screens

```text
Read AGENTS.md, docs/SPEC.md, and src/contracts.js. I am Member C.
Edit ONLY `src/screens/**` and `src/components/**`. Use ONLY `src/services.js`.

Build:
1. `RollCallScreen`:
   - Displays huge `rollNo` (text, keeps `"001"`), large student `name`, `usn`, and clear progress (`25 of 100` + progress bar).
   - Two VERY large, well-separated buttons (min 80dp height, high contrast WCAG AA): `PRESENT` (green) and `ABSENT` (red).
   - Smaller secondary controls separated away from P/A: `Undo`, `Pause`, `Review`.
   - Synchronous double-tap guard using `useRef(false)` (`isSavingRef.current`) PLUS React state disabling buttons while `markStudent` or `undoLastAction` is in flight.
   - Pass `expectedPosition: session.currentPosition` and a unique `requestId` on every mark.
   - When the session transitions to `REVIEW`, automatically navigate to `ReviewScreen`.
   - Handle large system fonts cleanly without clipping roll number, name, or buttons.
2. `ReviewScreen`:
   - Summary bar: `Present`, `Absent`, `Unmarked`, `Total`.
   - Filter chips: `Unmarked`, `Absent`, `All`.
   - Tapping any student opens a clean correction modal (`Present`, `Absent`, with no silent default).
   - `Submit Attendance` button: if `unmarked > 0`, show explicit confirmation warning ("X students are unmarked. They will stay BLANK, not Absent. Submit anyway?"). Call `submitSession({ sessionId, allowUnmarked: true })` only after confirming.
   - `Cancel Session` with confirmation dialog.
   - `Undo Last` button (returns to RollCall at that student).

Write component tests in `src/screens/__tests__/RollCallScreen.test.js` and `ReviewScreen.test.js`:
- Fast double tap on `ABSENT` (two synchronous presses in a row) calls `markStudent` **exactly ONCE**.
- Buttons become disabled while save promise is pending.
- Tapping `Undo` calls `undoLastAction` and renders the restored student.
- Review shows correct P/A/Unmarked counts.
- Submitting with unmarked > 0 shows warning modal and does NOT call `submitSession` until user confirms.
Run `npm test` and show output.
```

### 10.4 Integration Prompt (Member C, after A and B merge)

```text
I am Member C integrating M3. Pull main first.
1. Update `src/services.js` to replace the fake Attendance functions (`startSession`, `getSessionState`, `markStudent`, `undoLastAction`, `pauseSession`, `resumeSession`, `goToReview`, `correctRecord`, `submitSession`, `cancelSession`) with Member A's real `src/attendance/engine.js` functions bound to the live `db`.
2. Keep fakes ONLY for Recovery/History, Export, and Backup.
3. Run `npm test` and tell me in simple English exactly what to tap on the phone to verify M3.
```

### M3 Phone Test Table

| Do this | Expected | Pass |
| --- | --- | --- |
| Mark all 100 students | Review counts add up to 100; smooth & responsive (<100ms feel) | [ ] |
| Tap `Absent` twice very fast | Only ONE student marked; next student untouched | [ ] |
| Mark `Absent`, then tap `Undo` | Same student returns, status unmarked (`NULL`) | [ ] |
| Mark student 100, then tap `Undo` on Review | Returns to RollCall at student 100, unmarked | [ ] |
| Leave 1 student unmarked and submit | Explicit warning shown; after confirming, student stays blank (not Absent) | [ ] |
| Turn on Android Extra-Large font size | Roll No, Name, `Present`, `Absent` stay readable and tappable | [ ] |

**Exit Gate:** A, B, C merged; all M3 tests + phone tests pass.

---

## 11. M4: Recovery, History & Hard Import Edge Cases

**Prerequisite:** M3 merged. Create `a-m4`, `b-m4`, `c-m4`.

### 11.1 Member A — Unfinished Session Recovery, History & Percentages

```text
Read AGENTS.md, docs/SPEC.md, and src/contracts.js. I am Member A.
Edit ONLY `src/attendance/**` and `src/database/**`.

Build `src/attendance/history.js` implementing (each taking `db` first):
1. `findUnfinishedSessions(db)`: returns all sessions with status in `('IN_PROGRESS','PAUSED','REVIEW')`, joined with class name, subject name, and live P/A/Unmarked counts, ordered by `updated_at DESC`.
2. `listSessionHistory(db, { classId, subjectId, includeCancelled })`: returns sessions with counts (`present`, `absent`, `unmarked`, `total`).
3. `getStudentPercentages(db, { classId, subjectId })`: computes `P / (P + A) * 100` from `COMPLETED` sessions only. Returns `null` when `P + A === 0`. Includes inactive students who have history.
4. `getChangeLog(db, { sessionId, classId, subjectId })`: returns `attendance_events` joined with snapshot roll/usn/name and subject/date, newest first.

Write Jest tests in `src/attendance/__tests__/history.test.js` using a temporary **file-backed** SQLite DB (not `:memory:`):
- Start 100-student session, mark 65 students, **close the DB**, reopen the file from disk, run migrations again (idempotent check).
- `findUnfinishedSessions` finds the session at `current_position === 65`.
- `resumeSession` restores exact student 66 next.
- `undoLastAction` AFTER reopen successfully undoes student 65 (proves undo stack survived restart!).
- `getStudentPercentages` ignores `CANCELLED` and `IN_PROGRESS` sessions, keeps `NULL` out of denominator, returns `null` when `P + A === 0`, and includes inactive student with history.
- `getChangeLog` returns old status, new status, source, and reason for history corrections.
Run `npm test` and show output.
```

### 11.2 Member B — Difficult Import Files Hardening

```text
Read AGENTS.md and src/contracts.js. I am Member B.
Edit ONLY `src/students/**` and `scripts/**`.

Harden `parseWorkbook.js` and `validateImport.js` against messy real-world files. Every case must return a clean plain-English error or warning — NEVER a crash:
1. Extra blank rows before header, between students, and at bottom.
2. Leading/trailing spaces around roll numbers, USNs, and names.
3. Numbers stored as text vs numeric Excel cells (keep leading zeros; handle formula-cached cells cleanly).
4. Different header variations (`Reg No`, `University Seat No`, `Student Name`, `Roll`, `SR NO`, mixed case, extra spaces).
5. Non-xlsx file (e.g., `.csv` or `.txt` renamed to `.xlsx`, or empty 0-byte file) → `FILE_INVALID`.
6. Password-protected / encrypted `.xlsx` file (OLE2 header bytes `D0 CF 11 E0`) → `FILE_ENCRYPTED`.
7. File with only headers and 0 student rows → clean message.
8. Names containing Unicode / accents / apostrophes / leading `=`.

Add fixture generator helpers (in `scripts/` or test helper) and one Jest test per case above in `src/students/__tests__/difficultFiles.test.js`.
Run `npm test` and show output.
```

### 11.3 Member C — Recovery Banner, History Screen & Safe Back Button

```text
Read AGENTS.md, docs/SPEC.md, and src/contracts.js. I am Member C.
Edit ONLY `src/screens/**`, `src/components/**`, and `src/navigation/**`. Use ONLY `src/services.js`.

Build:
1. **Home Screen Recovery Banner**: on focus/app start, call `findUnfinishedSessions()`. If any exist, prominently display a card showing class, subject, progress (`65 of 100`), status, and a `Resume` button (plus `Discard/Cancel` with confirmation).
2. **History Screen**:
   - Filters for Class and Subject.
   - Tab 1: **Percentages** — roll no, name, `P`, `A`, `%` (shows `—` when blank/`null`, tags inactive students clearly).
   - Tab 2: **Sessions** — list of sessions with date, slot (`S1`/`S2`), status badge, P/A/Unmarked counts. Tap a session to inspect records and correct a `COMPLETED` record with a **required reason** input.
   - Tab 3: **Change Log** — shows old status → new status, source, reason, and timestamp.
3. **Safe Android Back Button in RollCallScreen**: intercept `beforeRemove` / `BackHandler` while `IN_PROGRESS`. Offer: `Pause & Leave`, `Cancel Session`, or `Stay`. Never silently drop progress.

Write component tests:
- Home renders recovery banner when unfinished session exists and navigates to RollCall/Review on tap.
- History displays `—` (never `NaN` or `0%`) when percentage is `null`.
- History correction modal blocks saving when reason is blank.
Run `npm test` and show output.
```

### 11.4 Integration Prompt (Member C, after A and B merge)

```text
I am Member C integrating M4. Pull main first.
1. Update `src/services.js` to wire real `findUnfinishedSessions`, `listSessionHistory`, `getStudentPercentages`, and `getChangeLog` from Member A's `src/attendance/history.js`.
2. Keep fakes ONLY for Export and Backup.
3. Run `npm test` and give me plain-English phone verification steps.
```

### M4 Phone Test Table

| Do this | Expected | Pass |
| --- | --- | --- |
| Mark 65 of 100, swipe app away from recents, reopen | Home shows unfinished session banner at 65 of 100 | [ ] |
| Tap `Resume` and tap `Undo` | Student 65 returns, unmarked | [ ] |
| Restart phone mid-session (at 65), open app | Resumes cleanly at 65, Undo still works | [ ] |
| Press Android hardware Back during RollCall | Prompt offers Stay / Pause & Leave / Cancel | [ ] |
| Correct an old `COMPLETED` record with reason | Change Log shows old status, new status, reason; % updates | [ ] |
| Import messy file (spaces, blank rows, renamed `.txt`) | Clear message, zero crashes | [ ] |

**Exit Gate:** A, B, C merged; all M4 tests + phone tests pass.

---

## 12. M5: Full Excel Workbook Export

**Prerequisite:** M4 merged. Create `a-m5`, `b-m5`, `c-m5`.

### 12.1 Member A — Consistent Export Read Query

```text
Read AGENTS.md, docs/SPEC.md, and src/contracts.js. I am Member A.
Edit ONLY `src/database/**` and `src/attendance/**`.

Build `getClassSemesterExportData(db, { classId, semesterId })`:
- Perform the read inside a single consistent transaction (read snapshot) so no half-finished concurrent write can skew sheets.
- Return `{ meta, students, subjects, sessions, records, events }`.
- Include ALL active students PLUS any inactive students who have at least one attendance record in any session of that class.
- Return `NOT_FOUND` cleanly if class/semester does not exist or mismatch.

Write Jest tests in `src/database/__tests__/exportData.test.js`:
- Inactive student WITH history is included.
- Inactive student WITH NO history is excluded (or clearly flagged `hasHistory: false` — match spec).
- Mismatched `classId` / `semesterId` returns `NOT_FOUND`.
- All subjects, sessions (including cancelled for Session Log), records, and events match inserted fixtures exactly.
Run `npm test` and show output.
```

### 12.2 Member B — Full ExcelJS Workbook Writer & Atomic Share

```text
Read AGENTS.md, docs/SPEC.md section 3, and src/contracts.js. I am Member B.
Edit ONLY `src/excel/**`.

Build:
1. `src/excel/writeWorkbook.js` using ExcelJS + pure builders from `workbookData.js`:
   - Build all 6 sheet types from `docs/SPEC.md` section 3:
     `README`, `Student Master`, one sheet per Subject, `Summary`, `Session Log`, `Change Log`.
   - Frozen headers (and `Roll No`, `USN`, `Name` columns on subject & summary sheets).
   - Auto-filters on data tables and sensible explicit column widths (no `###` truncation).
   - Percentage formulas (`=IF(total=0,"",present/total)`) with Excel **cached `result` values** (`{ formula: '...', result: 0.9 }`) and `numFmt: '0.0%'`.
   - Colours: Present soft green (`#D9EAD3`), Absent soft red (`#F4CCCC`), unmarked blank. Legend on `README`.
   - Landscape print setup, fit to 1 page wide, repeat header row.
   - `roll_no` and `usn` forced to text (`numFmt: '@'`, string type).
   - Prevent formula injection: names/text starting with `=`, `+`, `-`, `@`, `\t`, `\r` written safely as literal string (never formula object).
   - Use `workbook.xlsx.writeBuffer()` (NO streams/fs).
2. `src/excel/exportService.js`:
   - Implement `exportClassSemesterWorkbook({ classId, semesterId })` (taking `getExportDataFn` injectable for tests).
   - Atomic write using `expo-file-system` (`File`, `Directory`, `Paths` — NO `/legacy`):
     1. Write bytes to temp file (`<name>.tmp.xlsx`) in `Paths.document/exports/`.
     2. Verify temp file exists, `size > 0`, AND reopen bytes in ExcelJS to confirm readable sheet count.
     3. Delete old target only after verification succeeds, then `tempFile.move(targetFile)`.
     4. On ANY error (including low storage), delete temp file, leave existing export untouched, and return `{ ok: false, error: { code: 'STORAGE_FULL' | 'EXPORT_FAILED', message } }`.
   - Implement `shareFile({ fileUri, mimeType, dialogTitle })` using `expo-sharing`.

Write Jest tests in `src/excel/__tests__/writeWorkbook.test.js`:
- Generate workbook buffer, read it BACK with ExcelJS, and assert:
  - Exact sheet names (including long & similar subject names > 31 chars with `/ : ? * [ ]`).
  - `"001"` reads back as string `"001"`.
  - Name `"=SUM(1,2)"` reads back as literal string (not a formula cell!).
  - Unmarked cell is empty/null (never `"A"`).
  - Percentage cell has BOTH formula AND cached `result` (`0.9` for 27/30, `""` for 0/0).
  - Two sessions on same date yield 2 distinct columns.
  - Atomic failure test: if simulated write/verify fails, previous target file remains intact and temp file is removed.
Run `npm test` and show output.
```

### 12.3 Member C — Export Screen

```text
Read AGENTS.md, docs/SPEC.md, and src/contracts.js. I am Member C.
Edit ONLY `src/screens/**` and `src/components/**`. Use ONLY `src/services.js`.

Build `ExportScreen`:
- Select Class and Semester.
- `Export Excel` button with clear progress/busy state.
- On success: show filename, size, sheet count, and a prominent `Share Workbook` button (`shareFile`).
- On failure: show plain-English error message AND explicitly reassure the user: **"Your attendance data is still safely saved in the app."**
- Leave clean placeholder section for Backup & Restore (built in M6).

Write component test in `src/screens/__tests__/ExportScreen.test.js`:
- Shows success state with Share button after export resolves.
- Shows "still safely saved" reassurance when export fails.
Run `npm test` and show output.
```

### 12.4 Integration Prompt (Member C, after A and B merge)

```text
I am Member C integrating M5. Pull main first.
1. Update `src/services.js` to wire real `getClassSemesterExportData` (Member A), `exportClassSemesterWorkbook` (Member B, injected with A's export data function), and `shareFile` (Member B).
2. Keep fakes ONLY for Backup & Restore.
3. Run `npm test` and give me plain-English steps to test export on the phone and open the `.xlsx` on a laptop.
```

### M5 Phone + Laptop Verification Table

| Do this | Expected | Pass |
| --- | --- | --- |
| Export workbook on phone, share to laptop | File transfers cleanly with `.xlsx` extension | [ ] |
| Open in **Microsoft Excel or LibreOffice** | ZERO repair warnings or corruption dialogs | [ ] |
| Compare P/A grid to app History | Every cell matches; unmarked cells are completely empty | [ ] |
| Calculate 3 students' % by hand | Excel shows exact match (formula + cached value both work) | [ ] |
| Check roll number `001` and USN | Displayed as exact text `001`, not `1` | [ ] |
| Check student named `=TEST` (if present) | Displayed literally as `=TEST`, no `#NAME?` error | [ ] |
| Print preview in Excel/LibreOffice | Landscape, fits 1 page wide, header row repeats | [ ] |

**Exit Gate:** A, B, C merged; all M5 tests + Excel/LibreOffice laptop check pass.

---

## 13. M6: Backup, Restore & Full 500×60 End-to-End Test

**Prerequisite:** M5 merged. Create `a-m6`, `b-m6`, `c-m6`.

### 13.1 Member A — Safe Backup & Atomic Restore

```text
Read AGENTS.md, docs/SPEC.md, and src/contracts.js. I am Member A.
Edit ONLY `src/backup/**` (and read-only helpers from `src/database/**`).

Build `src/backup/backupService.js` implementing `createBackup`, `inspectBackupFile`, `restoreBackup`:
- **Backup (`createBackup`):**
  - Never copy the live `.db` file directly (WAL may contain uncommitted data!).
  - Use `SQLite.backupDatabaseAsync({ sourceDatabase, sourceDatabaseName: 'main', destDatabase, destDatabaseName: 'main' })` into a temporary standalone backup DB file in `Paths.document/backups/` (or `serializeAsync()` fallback only if needed; explain choice).
  - Run `PRAGMA integrity_check` on the backup DB before closing it.
  - Return `{ fileUri, fileName, byteSize, createdAt, counts }` (table row counts for verification).
- **Inspect (`inspectBackupFile`):**
  - Read bytes (handle Android `content://` URIs copied into cache first if needed).
  - Check non-empty size and SQLite magic header (`"SQLite format 3\0"`).
  - Open temp copy read-only, run `PRAGMA integrity_check === 'ok'`, verify required tables exist, verify `PRAGMA user_version >= 1 && <= SCHEMA_VERSION`.
  - Return `{ valid, schemaVersion, counts, error? }`. Reject corrupt/random files with `FILE_INVALID` or `SCHEMA_MISMATCH`.
- **Restore (`restoreBackup`):**
  1. Run `inspectBackupFile` first — abort immediately if invalid (touch nothing).
  2. Create a **safety backup** of the current live DB via `createBackup()`.
  3. Restore cleanly using `backupDatabaseAsync` (or close live DB, delete `-wal`/`-shm` sidecars, replace with validated file, reopen live DB with `PRAGMA foreign_keys = ON;`, `WAL`, `busy_timeout`).
  4. Verify restored DB row counts match the inspected backup counts.
  5. If ANY step fails, automatically roll back to the safety backup and return `RESTORE_FAILED`.

Write Jest tests in `src/backup/__tests__/backupService.test.js` (using `testAdapter` + injected FS/DB hooks for unit isolation and real file-backed `node:sqlite` tests):
- Backup → add new session → restore → new session is gone and every table count + record equals original.
- Restore with random text file / truncated file / wrong schema version → rejected cleanly, live data 100% untouched.
- Simulated failure mid-restore → rolls back to safety backup, live data intact.
Run `npm test` and show output.
```

### 13.2 Member B — 500 Students × 60 Sessions End-to-End Benchmark

```text
Read AGENTS.md and docs/SPEC.md. I am Member B.
Edit ONLY `scripts/**` and `src/excel/__tests__/**`.

Create `scripts/e2e500x60.js` (runnable via `node --disable-warning=ExperimentalWarning scripts/e2e500x60.js`):
1. Spin up a fresh file-backed SQLite database using Member A's `testAdapter` and real `migrations.js`.
2. Create 1 year, 1 semester, 1 class, 3 subjects.
3. Generate & import 500 students (including `"001"`–`"500"`, one name with `=TEST`).
4. Run 60 sessions across the 3 subjects (20 each, including 2 sessions on the same date, some unmarked `NULL` records, 2 `CANCELLED` sessions, and 5 `COMPLETED` corrections with reasons). Total = 30,000 attendance records.
5. Call Member A's `getClassSemesterExportData` and Member B's workbook generator to write a real `.xlsx` file.
6. Read the generated `.xlsx` back with ExcelJS and compare **EVERY SINGLE cell status** (`P`, `A`, blank) and percentage against direct SQLite queries.
7. Print a clear summary: total elapsed time (DB seed, export query, Excel build, read-back verify), `.xlsx` file size in KB/MB, memory peak (RSS), and PASS/FAIL.
Fail with exit code 1 if ANY cell mismatches.
Run the script and paste the full benchmark output.
```

### 13.3 Member C — Backup & Restore UI

```text
Read AGENTS.md and src/contracts.js. I am Member C.
Edit ONLY `src/screens/**` and `src/components/**`. Use ONLY `src/services.js`.

Add a **Backup & Restore** section to `ExportScreen`:
- Clear reminder banner: **"Save your backup file outside this phone (Google Drive, laptop, USB). Uninstalling the app deletes all data."**
- `Create Backup` button → calls `createBackup()`, shows filename, size, counts, and `Share Backup` button (`shareFile`).
- `Restore Backup` button:
  1. Picks file via `expo-document-picker` and calls `inspectBackupFile()`.
  2. If invalid, shows clear plain-English error ("This file is not a valid backup. Your data was NOT changed.").
  3. If valid, shows a **second explicit confirmation modal** displaying backup date, student/session counts, and warning: **"This will REPLACE all current attendance data on this phone."**
  4. User must tap `Replace My Data` to invoke `restoreBackup()`.
  5. Show success message + refresh app state cleanly (re-check unfinished sessions).

Write component tests in `src/screens/__tests__/BackupRestore.test.js`:
- Invalid backup file shows rejection message and never enables Replace button.
- Valid backup requires the second confirmation modal before calling `restoreBackup`.
- External-storage reminder text is always visible.
Run `npm test` and show output.
```

### 13.4 Integration Prompt (Member C, after A and B merge)

```text
I am Member C integrating M6. Pull main first.
1. Update `src/services.js` to wire real `createBackup`, `inspectBackupFile`, and `restoreBackup` from Member A's `src/backup/backupService.js`.
2. ALL functions in `src/services.js` should now be REAL (zero fakes remaining in `src/services.js`).
3. Run `npm test` and `node --disable-warning=ExperimentalWarning scripts/e2e500x60.js`.
4. Give me plain-English phone test instructions for Backup, Restore, and Corrupt File checks.
```

### M6 Phone Test Table

| Do this | Expected | Pass |
| --- | --- | --- |
| Create backup and share to laptop/Drive | `.db` backup file saved cleanly outside phone | [ ] |
| Take 1 new session, then restore backup | Warning shown twice; after restore, new session gone, old data exact match | [ ] |
| Try restoring a random PDF/image/text file | Rejected cleanly; current attendance data unchanged | [ ] |
| Fill a test phone nearly full, try Excel export | Clear storage error + "attendance data is still saved"; DB intact | [ ] |
| Check `e2e500x60.js` output | 30,000 rows verified 0 mismatches; reasonable time & file size | [ ] |

**Exit Gate:** A, B, C merged; 500×60 benchmark + all M6 tests + phone tests pass.

---

## 14. M7: Release APK, Upgrade Test & Airplane Mode Sign-Off

**Prerequisite:** M6 merged and passed.

### 14.1 Member C — Production Hardening & EAS APK Setup

```text
Read AGENTS.md and docs/SPEC.md. I am Member C preparing the M7 release APK.
1. Remove the temporary `Test ExcelJS (TEMP)` button from Home and remove unused dev-only imports from `App.js` / screens.
2. Confirm `src/services.js` has ZERO imports from `src/fakes.js`. (Keep `src/fakes.js` ONLY if unit tests reference it, or update `src/__tests__/contracts.test.js` so it validates `src/services.js` exports every `CONTRACT_METHODS` key without relying on fakes.)
3. Configure `app.json`:
   - Clean display `name`, `slug`, unique Android `package` (e.g., `com.<team>.attendance`), `version: "1.0.0"`, `android.versionCode: 1`.
   - Proper app icon, adaptive icon, splash screen.
   - Portrait orientation lock (unless landscape desired).
   - Remove unused permissions.
4. Create `eas.json` with a `preview` profile that builds an installable Android **APK** (`"buildType": "apk"`).
5. Run `npx expo-doctor` and `npm test`. Fix any warnings before finishing.
6. Give me the exact EAS build commands and step-by-step instructions to download and install the APK on all 3 phones.
Remind me in bold to keep using the **same Expo account and signing keystore** for all future updates, and to back up before ever uninstalling.
```

> **Build command reminder:** `npx eas build -p android --profile preview` (internet needed only on EAS cloud build servers; the installed APK runs 100% offline).

### 14.2 Two-Build Update Verification (`versionCode` 1 → 2)

To actually prove an app update preserves live SQLite data:
1. Install APK v1 (`version: "1.0.0"`, `versionCode: 1`).
2. Import 100 students, take 2 sessions, create a backup.
3. Bump `app.json` to `version: "1.0.1"`, `versionCode: 2` (same `package`, same Expo account/keystore).
4. Build and install APK v2 **directly over v1** (do NOT uninstall v1!).
5. Confirm all students, sessions, and change logs are intact.

### 14.3 Final Airplane Mode Test Matrix (On Release APK, NOT Dev Client)

Turn **ON Airplane Mode** (Wi-Fi OFF, Mobile Data OFF) on all three phones before starting.

| Member | Required Checks | Pass |
| --- | --- | --- |
| **A** | Force-close mid roll call → resumes cleanly; reboot phone mid roll call → resumes + Undo works; install v2 APK over v1 → zero data loss; create & restore backup offline | [ ] |
| **B** | Import `100`, `500`, `bad`, and messy files offline; export full semester workbook offline; copy via USB/Bluetooth/Share to laptop; zero Excel/LibreOffice repair warnings; check `001` & formulas | [ ] |
| **C** | Complete real 100-student roll call in airplane mode; test extra-large system font; test smallest available Android screen; test Android hardware Back during RollCall; time a fresh teacher doing 10 students unassisted | [ ] |

**Done Means:** Every table in M0–M7 passes, `npm test` passes, `e2e500x60.js` passes, and a teacher who has never seen the app can take a roll call without help.

---

## 15. Master Test & Quality Checklist

| Category | Key Checks |
| --- | --- |
| **Correctness** | `NULL ≠ A`; `% = P/(P+A)` completed only; blank on `0/0`; `roll_no` text (`001`); local date (not UTC); non-consecutive rolls work |
| **Atomicity & Recovery** | Exclusive txn uses `txn` only; rollback leaves zero partial writes; undo stack persists across force-close & reboot; double-tap marks once |
| **Excel Safety** | Sheet names ≤ 31 chars & unique; formula injection safe (`=`, `+`, `-`, `@`, `\t`, `\r`); cached formula results; temp-verify-replace atomic write; no Excel repair warning |
| **Backup Safety** | Uses `backupDatabaseAsync` (no raw `.db` copy with WAL); integrity check + schema version check; safety snapshot + automatic rollback on failure |
| **Performance** | RollCall tap feels `<100ms`; typical DB queries `<200ms`; 500 students imports smoothly; 500×60 (30,000 rows) exports without crash/OOM |
| **Accessibility & UX** | WCAG AA contrast; ≥ 48dp touch targets; huge separated P/A buttons; large font scaling safe; safe Android Back button; loading/empty/error states |
| **Offline Proof** | Verified on release APK in Airplane Mode (zero network calls) |

---

## 16. Fix, Debug, Review & Recovery Prompt Toolkit (10 Prompts)

### 16.1 Something Broke in My Folders
```text
I am Member <A/B/C>.
What I did: <exact steps>.
What I expected: <expected result>.
What happened: <actual result + full red error text>.
Find the root cause and explain it in simple English. Write a failing test first, show it failing, fix the root cause, then rerun all tests. Edit ONLY my folders.
```

### 16.2 Bug Is in Another Member's Folder
```text
Do NOT edit any file. Write a short, clear bug report I can send to Member <X> containing:
1. Steps to reproduce.
2. Expected vs actual result.
3. Exact error text.
4. Likely file and line.
5. Suggested test case to prevent it returning.
```

### 16.3 Agent Keeps Looping / Failing
```text
STOP. Do not edit any files.
1. List what you already tried and why each failed.
2. List what you know for certain from real output.
3. Give 2 other possible root causes.
4. Propose the smallest single check to test each hypothesis.
```

### 16.4 Metro / Hermes / ExcelJS Polyfill Error
```text
We hit a React Native / Hermes / Metro error related to ExcelJS or polyfills:
<paste full red error>.
Do NOT switch away from ExcelJS and do NOT install random packages.
Check `index.js` load order (`global.Buffer`, `process`), `package.json`, and whether any code uses Node `fs` or streams instead of `writeBuffer()`. Explain the exact fix in simple English before editing.
```

### 16.5 SQLite Migration, Foreign Key or Lock Error
```text
We hit an SQLite error: <paste full error>.
Check:
1. Are `PRAGMA foreign_keys = ON`, `journal_mode = WAL`, and `busy_timeout` set on this connection?
2. Is every query inside `withExclusiveTransactionAsync` running on `txn` (never outer `db`)?
3. Did a migration change schema without bumping `PRAGMA user_version`?
Explain the root cause simply, add a regression test, then fix.
```

### 16.6 EAS / Android Build Failure
```text
Our Android build failed with: <paste build log snippet>.
Do NOT change app logic or disable checks. Diagnose whether this is an `app.json`, `eas.json`, dependency version mismatch (`npx expo-doctor`), or Gradle/SDK issue. Propose the smallest fix and show the exact rerun command.
```

### 16.7 Git Merge Conflict Resolution
```text
We hit a Git merge conflict on branch <branch>.
List every conflicted file and explain in simple English what both sides changed.
Do NOT guess on `src/contracts.js` or another member's folders — ask me first before picking a side on those files. For my own files, propose the safe merge resolution and rerun `npm test` after resolving.
```

### 16.8 Safely Revert a Bad Merge on `main`
```text
A merged PR broke `main`. Do NOT run `git push --force` or delete history.
Identify the bad merge commit, explain what `git revert -m 1 <commit>` will undo, and give me the exact safe commands to revert it via a new PR.
```

### 16.9 Review Another Member's Pull Request
```text
Review this branch against AGENTS.md, docs/SPEC.md, src/contracts.js, and Milestone M<number>. Do NOT change any code.
Report in this strict order:
1. CRITICAL: anything that could lose, corrupt, or falsify attendance data (NULL treated as A, missing transaction, wrong date, broken backup/restore, formula injection).
2. OWNERSHIP: any file edited outside the member's owned folders or unauthorized edit to `src/contracts.js`.
3. API COMPLIANCE: any use of `expo-file-system/legacy`, TypeScript, Java, Node streams, or UTC `toISOString()` for `session_date`.
4. MISSING TESTS: edge cases required for this milestone that are not tested.
5. Clear verdict: APPROVE or REQUEST CHANGES in simple English.
```

### 16.10 Explain Code or Plan in Plain English
```text
Do NOT edit anything. Explain `<file or plan>` as if I cannot read code:
- What problem it solves.
- Step by step what happens when a teacher taps a button.
- What could go wrong and how this code prevents it.
Keep it under 150 words.
```

---

## 17. Printable Milestone Sign-Off Tracker

| Milestone | Member A | Member B | Member C | Integration / Tests | Merged Order A→B→C |
| --- | --- | --- | --- | --- | --- |
| M0: Setup & Utils | [ ] | [ ] | [ ] | [ ] | N/A |
| M1: Contracts & Fakes | [ ] | [ ] | [ ] | [ ] | [ ] (Shared) |
| M2: DB & Import | [ ] | [ ] | [ ] | [ ] | [ ] |
| M3: Roll Call & Builders | [ ] | [ ] | [ ] | [ ] | [ ] |
| M4: Recovery & History | [ ] | [ ] | [ ] | [ ] | [ ] |
| M5: Excel Export | [ ] | [ ] | [ ] | [ ] | [ ] |
| M6: Backup & 500×60 E2E | [ ] | [ ] | [ ] | [ ] | [ ] |
| M7: Release APK & Offline | [ ] | [ ] | [ ] | [ ] | [ ] |
