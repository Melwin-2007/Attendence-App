/**
 * Browser-only preview adapter (Metro automatically resolves .web.js on web).
 * Android builds keep using src/services.js with real expo-sqlite & expo-file-system.
 *
 * Uses in-memory sample data (74 seeded students from students.txt) for interactive UI preview,
 * plus real ExcelJS .xlsx generation & browser file download.
 */
import { ok } from './contracts';
import { buildWorkbookBuffer } from './excel/writeWorkbook';
import * as fakes from './fakes';
import { sanitizeFileNamePart } from './excel/workbookData';

const exportedFileNames = new Map();

export async function initServices() {
  return ok({ ready: true, webPreview: true });
}

export function setActiveDatabase() {
  // No-op on web preview (uses in-memory fakes).
}

export const createAcademicYear = fakes.createAcademicYear;
export const listAcademicYears = fakes.listAcademicYears;
export const createSemester = fakes.createSemester;
export const listSemesters = fakes.listSemesters;
export const createClass = fakes.createClass;
export const listClasses = fakes.listClasses;
export const createSubject = fakes.createSubject;
export const listSubjects = fakes.listSubjects;
export const listStudents = fakes.listStudents;
export const upsertRoster = fakes.upsertRoster;
export const pickExcelFile = fakes.pickExcelFile;
export const previewStudentImport = fakes.previewStudentImport;
export const confirmStudentImport = fakes.confirmStudentImport;
export const startSession = fakes.startSession;
export const getSessionState = fakes.getSessionState;
export const markStudent = fakes.markStudent;
export const undoLastAction = fakes.undoLastAction;
export const pauseSession = fakes.pauseSession;
export const resumeSession = fakes.resumeSession;
export const goToReview = fakes.goToReview;
export const correctRecord = fakes.correctRecord;
export const submitSession = fakes.submitSession;
export const cancelSession = fakes.cancelSession;
export const findUnfinishedSessions = fakes.findUnfinishedSessions;
export const listSessionHistory = fakes.listSessionHistory;
export const getStudentPercentages = fakes.getStudentPercentages;
export const getChangeLog = fakes.getChangeLog;
export const getClassSemesterExportData = fakes.getClassSemesterExportData;
export const createBackup = fakes.createBackup;
export const inspectBackupFile = fakes.inspectBackupFile;
export const restoreBackup = fakes.restoreBackup;

export async function exportClassSemesterWorkbook({ classId, semesterId }) {
  const dataRes = await fakes.getClassSemesterExportData({ classId, semesterId });
  if (!dataRes.ok) return dataRes;

  const { bytes, sheetNames } = await buildWorkbookBuffer(dataRes.data);
  const { meta } = dataRes.data;
  const fileName = `${sanitizeFileNamePart(meta.className)}_${sanitizeFileNamePart(meta.semesterName)}.xlsx`;

  let blobUrl = `web-memory://${fileName}`;
  if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
    const blob = new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    blobUrl = URL.createObjectURL(blob);
  }
  exportedFileNames.set(blobUrl, fileName);

  return ok({
    fileUri: blobUrl,
    fileName,
    byteSize: bytes.byteLength,
    sheetNames,
  });
}

export async function shareFile({ fileUri, dialogTitle }) {
  if (typeof document !== 'undefined' && String(fileUri).startsWith('blob:')) {
    const link = document.createElement('a');
    link.href = fileUri;
    link.download = exportedFileNames.get(fileUri) || `${sanitizeFileNamePart(dialogTitle)}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
  return ok({ shared: true });
}
