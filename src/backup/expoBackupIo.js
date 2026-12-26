/**
 * Expo SDK 58 implementation of the backup IO adapter.
 * Uses modern expo-file-system (File, Directory, Paths — NO /legacy)
 * and SQLite.backupDatabaseAsync() (never copies the live WAL .db file directly).
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as SQLite from 'expo-sqlite';

import { DATABASE_FILE_NAME, applyConnectionPragmas } from '../database/connection';

const BACKUP_DIR_NAME = 'backups';
const TEMP_INSPECT_NAME = 'inspect_candidate.db';
const SAFETY_BACKUP_NAME = 'safety_before_restore.db';

function ensureBackupDir() {
  const dir = new Directory(Paths.document, BACKUP_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true });
  }
  return dir;
}

function getFileFromUri(fileUri) {
  return new File(fileUri);
}

/**
 * Builds the default Expo SDK 58 backup IO adapter passed into backupService.js.
 */
export function createExpoBackupIo() {
  return {
    async backupLiveDatabaseToFile(liveDb, targetFileName) {
      const backupDir = ensureBackupDir();
      const targetFile = new File(backupDir, targetFileName);
      if (targetFile.exists) {
        targetFile.delete();
      }

      const destDb = await SQLite.openDatabaseAsync(targetFileName, undefined, backupDir.uri);
      try {
        await SQLite.backupDatabaseAsync({
          sourceDatabase: liveDb,
          sourceDatabaseName: 'main',
          destDatabase: destDb,
          destDatabaseName: 'main',
        });
      } finally {
        await destDb.closeAsync();
      }

      return {
        fileUri: targetFile.uri,
        fileName: targetFileName,
        dirUri: backupDir.uri,
        byteSize: targetFile.size ?? 0,
      };
    },

    async readFileHeader(fileUri, length = 16) {
      const file = getFileFromUri(fileUri);
      if (!file.exists) {
        return { exists: false, size: 0, header: new Uint8Array(0) };
      }
      const bytes = await file.bytes();
      return {
        exists: true,
        size: bytes.byteLength,
        header: bytes.slice(0, length),
      };
    },

    async copyToInspectTemp(sourceUri) {
      const source = getFileFromUri(sourceUri);
      if (!source.exists) {
        throw new Error('Selected backup file does not exist.');
      }
      const tempFile = new File(Paths.cache, TEMP_INSPECT_NAME);
      if (tempFile.exists) {
        tempFile.delete();
      }
      const bytes = await source.bytes();
      await tempFile.write(bytes);
      return {
        uri: tempFile.uri,
        dirUri: Paths.cache.uri,
        fileName: TEMP_INSPECT_NAME,
      };
    },

    async openDatabaseAt(fileName, dirUri) {
      return SQLite.openDatabaseAsync(fileName, undefined, dirUri);
    },

    async deleteTempFile(fileUri) {
      const file = getFileFromUri(fileUri);
      if (file.exists) {
        file.delete();
      }
    },

    async createSafetySnapshot(liveDb) {
      return this.backupLiveDatabaseToFile(liveDb, SAFETY_BACKUP_NAME);
    },

    async replaceLiveDatabaseFromBackup({ liveDb, backupTempHandle, safetyUri, dbName = DATABASE_FILE_NAME }) {
      // Primary path: native SQLite backup directly into the live DB handle.
      // Safe with WAL and avoids stale -wal/-shm sidecars completely.
      try {
        await SQLite.backupDatabaseAsync({
          sourceDatabase: backupTempHandle.db,
          sourceDatabaseName: 'main',
          destDatabase: liveDb,
          destDatabaseName: 'main',
        });
        await applyConnectionPragmas(liveDb);
        return { db: liveDb };
      } catch (primaryError) {
        // Fallback: roll back cleanly from the safety snapshot handle.
        const safetyFile = getFileFromUri(safetyUri);
        if (safetyFile.exists) {
          const safetyDb = await SQLite.openDatabaseAsync(SAFETY_BACKUP_NAME, undefined, ensureBackupDir().uri);
          try {
            await SQLite.backupDatabaseAsync({
              sourceDatabase: safetyDb,
              sourceDatabaseName: 'main',
              destDatabase: liveDb,
              destDatabaseName: 'main',
            });
            await applyConnectionPragmas(liveDb);
          } finally {
            await safetyDb.closeAsync();
          }
        }
        throw new Error(`Restore failed and rolled back (${dbName}): ${primaryError.message}`);
      }
    },
  };
}
