# Attendance App Specification (Canonical Baseline)

Items marked `[VERIFY AGAINST SPEC.md]` are sensible defaults that the team can adjust before starting M2.

## 1. Purpose & Constraints
- Single-teacher, offline-only Android app for taking fast classroom attendance.
- Target class sizes: 10–500 students per class; 60+ sessions per semester.
- No cloud sync, no authentication, no internet required after APK install.
- Target interactions: <100ms UI response on RollCall tap; <200ms typical DB query.

## 2. Database Schema (`PRAGMA user_version = 1`)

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

1. **README** — App name, Class, Semester, Academic Year, local export timestamp, schema version, colour legend (`P` soft green `#D9EAD3`, `A` soft red `#F4CCCC`, blank unmarked), formula note, sheet directory.
2. **Student Master** — `Roll No` (`@`), `USN` (`@`), `Name`, `Status` (`Active`/`Inactive`), `Sort Order`. Includes inactive students with history. Frozen header + auto-filter.
3. **One Sheet per Subject** (sanitized, max 31 chars, unique) — `Roll No` (`@`), `USN` (`@`), `Name`, `Status`, one column per `COMPLETED` session (`YYYY-MM-DD` or `YYYY-MM-DD (S1)/(S2)`), trailing `Present`, `Absent`, `Total Marked`, `Percentage` (`=IF(total=0,"",present/total)` with cached `result`, `0.0%`). Frozen header + first 3 columns (`xSplit: 3, ySplit: 1`), auto-filter, landscape print fit to 1 page wide.
4. **Summary** — `Roll No`, `USN`, `Name`, `Status`, one `%` column per Subject, `Overall Present`, `Overall Absent`, `Overall %`. Frozen header + first 3 columns, auto-filter, landscape print setup.
5. **Session Log** — One row per session (ALL statuses). Columns: `Session ID`, `Subject`, `Date`, `Slot`, `Status`, `Present`, `Absent`, `Unmarked`, `Total`, `Started At`, `Submitted At`, `Cancel Reason`.
6. **Change Log** — Append-only dump of `attendance_events`: `Event ID`, `Date`, `Subject`, `Session ID`, `Roll No`, `USN`, `Student Name`, `From`, `To`, `Source`, `Reason`, `Changed At`.

## 4. Attendance Session State Machine

| From Status | Action | To Status | Rules |
| --- | --- | --- | --- |
| *(none)* | `startSession` | `IN_PROGRESS` | Fails if unfinished session exists for `(class_id, subject_id)`. Creates snapshot rows for active students. |
| `IN_PROGRESS` | `markStudent` | `IN_PROGRESS` or `REVIEW` | Saves mark + increments `current_position` in one txn. Moves to `REVIEW` after last student. |
| `IN_PROGRESS` / `REVIEW` | `undoLastAction` | `IN_PROGRESS` | Reverts last non-undone `MARK` action, restores `current_position`, writes `attendance_events`. |
| `IN_PROGRESS` | `pauseSession` | `PAUSED` | Safe stop; persists `paused_at`. |
| `PAUSED` | `resumeSession` | `IN_PROGRESS` | Resumes at saved `current_position`. |
| `IN_PROGRESS` / `PAUSED` | `goToReview` | `REVIEW` | Optional jump to Review screen anytime. |
| `REVIEW` | `correctRecord` | `REVIEW` | Changes `P ↔ A` or `NULL → P/A`. Logs `attendance_events` only if changing from `P`/`A`. |
| `REVIEW` | `submitSession` | `COMPLETED` | If any student is `NULL`, requires `allowUnmarked: true`. Unmarked stays `NULL`. |
| `IN_PROGRESS` / `PAUSED` / `REVIEW` | `cancelSession` | `CANCELLED` | Keeps rows for audit; excluded from percentages and subject sheets. |
| `COMPLETED` | `correctRecord` | `COMPLETED` | Requires non-empty `reason`. Always logs `attendance_events` (`source: 'HISTORY_CORRECT'`). |

## 5. Screens
1. **Home** — Unfinished session recovery banner, quick start roll call, navigation tiles (Setup, Import, History, Export).
2. **Setup** — Manage Academic Years, Semesters, Classes, Subjects.
3. **Import** — Select class, pick `.xlsx`, manual mapping fallback, preview with row-numbered errors, explicit confirm.
4. **RollCall** — Large Roll No, Name, USN, progress, huge separated `Present` and `Absent` buttons, `Undo`, `Pause`, `Review`, safe Back handling.
5. **Review** — Counts (`Present`, `Absent`, `Unmarked`), filter tabs, tap to correct, `Submit` with unmarked confirmation, `Cancel Session`.
6. **History** — Percentages, session list, record correction with required reason, change log.
7. **Export** — Export Excel + Share, Backup & Restore with double confirmation and external-storage reminder.
