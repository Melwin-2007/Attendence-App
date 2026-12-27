/**
 * Opens the real expo-sqlite database and applies mandatory PRAGMAs + migrations.
 * Safe to call on every app launch and after every restore.
 */
import * as SQLite from 'expo-sqlite';

import { seedDefaultDataIfEmpty } from './defaultSeed';
import { runMigrations } from './migrations';

export const DATABASE_FILE_NAME = 'attendance.db';

/**
 * Applies required connection-level PRAGMAs on EVERY open database handle.
 * @param {object} db
 */
export async function applyConnectionPragmas(db) {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA busy_timeout = 5000;');
}

/**
 * Initializes any compatible db handle (expo-sqlite or testAdapter) with PRAGMAs and migrations.
 * @param {object} db
 * @returns {Promise<{ db: object, migration: { fromVersion: number, toVersion: number, applied: number } }>}
 */
export async function initDatabase(db) {
  await applyConnectionPragmas(db);
  const migration = await runMigrations(db);
  return { db, migration };
}

/**
 * Opens the app's persistent SQLite database on Android and seeds the default
 * class/subject/students on first launch when the database is empty.
 * @param {string} [dbName=DATABASE_FILE_NAME]
 */
export async function openAppDatabase(dbName = DATABASE_FILE_NAME) {
  const db = await SQLite.openDatabaseAsync(dbName);
  await initDatabase(db);
  await seedDefaultDataIfEmpty(db);
  return db;
}
