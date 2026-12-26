# `src/backup/` — Owner: Member A (Data)

Put here (starting M6):
- `backupService.js` — `createBackup`, `inspectBackupFile`, `restoreBackup` using `SQLite.backupDatabaseAsync()` (never raw `.db` file copy).
- `__tests__/` — backup round-trip, corrupt file rejection, schema mismatch, and rollback tests.
