# `src/database/` — Owner: Member A (Data)

Put here (starting M2):
- `testAdapter.js` — async wrapper around `node:sqlite` (`DatabaseSync`) with strict `txn` checks.
- `connection.js` — `expo-sqlite` opener applying `foreign_keys`, `WAL`, `busy_timeout`, and migrations.
- `migrations.js` — idempotent versioned schema (`PRAGMA user_version = 1`).
- `setup.js` — academic years, semesters, classes, subjects.
- `roster.js` — `listStudents`, `upsertRoster`.
- `__tests__/` — Jest tests run on `testAdapter`.
