/**
 * Single import point for all UI screens.
 * ALL 33 CONTRACT_METHODS are wired to real Member A (Data/Attendance/Backup)
 * and Member B (Import/Export/Share) modules. Zero fakes remain here.
 */
import * as engine from './attendance/engine';
import * as history from './attendance/history';
import * as backup from './backup/backupService';
import { ERROR_CODES, err, ok } from './contracts';
import { getClassSemesterExportData as dbGetExportData } from './database/exportData';
import * as roster from './database/roster';
import * as setup from './database/setup';
import * as exportService from './excel/exportService';
import { pickExcelFile as bPickExcelFile } from './students/filePicker';
import * as importService from './students/importService';

let activeDb = null;

function requireDb() {
  if (!activeDb) {
    return err(
      ERROR_CODES.DB_ERROR,
      'Database is not ready yet. Please close and reopen the app.'
    );
  }
  return ok(activeDb);
}

/**
 * Sets the active database handle (used by initServices and integration tests).
 */
export function setActiveDatabase(db) {
  activeDb = db;
}

/**
 * Initializes the real Expo SQLite database on Android startup.
 */
export async function initServices() {
  try {
    if (activeDb) {
      return ok({ ready: true });
    }
    const { openAppDatabase } = require('./database/connection');
    activeDb = await openAppDatabase();
    return ok({ ready: true });
  } catch (error) {
    return err(
      ERROR_CODES.DB_ERROR,
      'Could not open local attendance database on this phone.',
      { cause: error.message }
    );
  }
}

// --- Setup (Member A) ---

export async function createAcademicYear(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return setup.createAcademicYear(dbRes.data, params);
}

export async function listAcademicYears() {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return setup.listAcademicYears(dbRes.data);
}

export async function createSemester(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return setup.createSemester(dbRes.data, params);
}

export async function listSemesters(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return setup.listSemesters(dbRes.data, params);
}

export async function createClass(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return setup.createClass(dbRes.data, params);
}

export async function listClasses(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return setup.listClasses(dbRes.data, params);
}

export async function createSubject(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return setup.createSubject(dbRes.data, params);
}

export async function listSubjects(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return setup.listSubjects(dbRes.data, params);
}

// --- Roster (Member A) ---

export async function listStudents(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return roster.listStudents(dbRes.data, params);
}

export async function upsertRoster(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return roster.upsertRoster(dbRes.data, params);
}

// --- Student Import (Member B -> Member A roster) ---

export async function pickExcelFile() {
  return bPickExcelFile();
}

export async function previewStudentImport(params) {
  return importService.previewStudentImport(params, {
    listStudentsFn: (args) => listStudents(args),
  });
}

export async function confirmStudentImport(params) {
  return importService.confirmStudentImport(params, {
    upsertRosterFn: (args) => upsertRoster(args),
  });
}

// --- Attendance Engine (Member A) ---

export async function startSession(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return engine.startSession(dbRes.data, params);
}

export async function getSessionState(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return engine.getSessionState(dbRes.data, params);
}

export async function markStudent(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return engine.markStudent(dbRes.data, params);
}

export async function undoLastAction(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return engine.undoLastAction(dbRes.data, params);
}

export async function pauseSession(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return engine.pauseSession(dbRes.data, params);
}

export async function resumeSession(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return engine.resumeSession(dbRes.data, params);
}

export async function goToReview(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return engine.goToReview(dbRes.data, params);
}

export async function correctRecord(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return engine.correctRecord(dbRes.data, params);
}

export async function submitSession(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return engine.submitSession(dbRes.data, params);
}

export async function cancelSession(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return engine.cancelSession(dbRes.data, params);
}

// --- Recovery & History (Member A) ---

export async function findUnfinishedSessions() {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return history.findUnfinishedSessions(dbRes.data);
}

export async function listSessionHistory(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return history.listSessionHistory(dbRes.data, params);
}

export async function getStudentPercentages(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return history.getStudentPercentages(dbRes.data, params);
}

export async function getChangeLog(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return history.getChangeLog(dbRes.data, params);
}

// --- Export (Member A data -> Member B ExcelJS writer & share) ---

export async function getClassSemesterExportData(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return dbGetExportData(dbRes.data, params);
}

export async function exportClassSemesterWorkbook(params) {
  return exportService.exportClassSemesterWorkbook(params, {
    getExportDataFn: (args) => getClassSemesterExportData(args),
  });
}

export async function shareFile(params) {
  return exportService.shareFile(params);
}

// --- Backup & Restore (Member A) ---

export async function createBackup() {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return backup.createBackup(dbRes.data);
}

export async function inspectBackupFile(params) {
  return backup.inspectBackupFile(params);
}

export async function restoreBackup(params) {
  const dbRes = requireDb();
  if (!dbRes.ok) return dbRes;
  return backup.restoreBackup(dbRes.data, params);
}
