/**
 * Pure workbook data transformation builders (Member B - M3).
 * No ExcelJS writing and no file I/O here — purely deterministic JS objects.
 *
 * Rules:
 * - NULL is NEVER treated as Absent.
 * - Percentage = P / (P + A) * 100, COMPLETED sessions only; null if P + A === 0.
 * - Two COMPLETED sessions on the same date get separate columns: "(S1)", "(S2)".
 * - Sheet names: max 31 chars, strip \ / ? * [ ] :, trim spaces/apostrophes, unique.
 * - Formula injection protection: flags strings starting with =, +, -, @, \t, \r.
 */
import { ATTENDANCE_STATUS, SESSION_STATUS } from '../contracts';
import { compareRollNo } from '../utils/naturalSort';

const INVALID_SHEET_CHARS = /[\\/?*[\]:]/g;
const FORMULA_TRIGGER_REGEX = /^[=+\-@\t\r]/;
const MAX_SHEET_NAME_LEN = 31;

/**
 * Sanitizes an Excel worksheet name to satisfy Excel's 31-char and character rules
 * and guarantees uniqueness across `usedNames`.
 *
 * @param {string} rawName
 * @param {Set<string>} [usedNames]
 * @returns {string}
 */
export function sanitizeSheetName(rawName, usedNames = new Set()) {
  let cleaned = String(rawName ?? '')
    .replace(INVALID_SHEET_CHARS, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^'+|'+$/g, '')
    .trim();

  if (!cleaned) {
    cleaned = 'Sheet';
  }

  let candidate = cleaned.slice(0, MAX_SHEET_NAME_LEN).trim().replace(/^'+|'+$/g, '') || 'Sheet';
  if (!usedNames.has(candidate.toLowerCase())) {
    usedNames.add(candidate.toLowerCase());
    return candidate;
  }

  let counter = 2;
  while (counter < 1000) {
    const suffix = `_${counter}`;
    const base = cleaned
      .slice(0, MAX_SHEET_NAME_LEN - suffix.length)
      .trim()
      .replace(/^'+|'+$/g, '') || 'Sheet';
    candidate = `${base}${suffix}`;
    if (!usedNames.has(candidate.toLowerCase())) {
      usedNames.add(candidate.toLowerCase());
      return candidate;
    }
    counter += 1;
  }

  const fallback = `Sheet_${Date.now()}`.slice(0, MAX_SHEET_NAME_LEN);
  usedNames.add(fallback.toLowerCase());
  return fallback;
}

/**
 * Inspects a string cell value for Excel formula-injection characters.
 * Returns literal text metadata so writers ALWAYS store string values (never formulas).
 *
 * @param {any} value
 * @returns {{ text: string, isFormulaRisk: boolean, numFmt: string }}
 */
export function safeTextCellValue(value) {
  const text = value === null || value === undefined ? '' : String(value);
  const isFormulaRisk = FORMULA_TRIGGER_REGEX.test(text);
  return {
    text,
    isFormulaRisk,
    numFmt: '@',
  };
}

/**
 * Sanitizes a filename stem for safe Android/Windows/macOS export filenames.
 */
export function sanitizeFileNamePart(value) {
  return (
    String(value ?? '')
      .replace(/[\\/?*[\]:"<>|]/g, '_')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Export'
  );
}

/**
 * Computes attendance percentage (0–100) or null when P + A === 0.
 */
export function computePercentage(present, absent) {
  const total = present + absent;
  if (total === 0) return null;
  return (present / total) * 100;
}

/**
 * Builds the attendance matrix for a single subject using COMPLETED sessions only.
 */
export function buildSubjectMatrix({ subject, students, sessions, records }) {
  const completedSessions = sessions
    .filter((s) => s.subjectId === subject.id && s.status === SESSION_STATUS.COMPLETED)
    .sort((a, b) => {
      if (a.sessionDate !== b.sessionDate) return a.sessionDate.localeCompare(b.sessionDate);
      if (a.slotNumber !== b.slotNumber) return a.slotNumber - b.slotNumber;
      return a.id - b.id;
    });

  // Count how many COMPLETED sessions occur on each local date to disambiguate same-day columns.
  const dateCounts = new Map();
  for (const s of completedSessions) {
    dateCounts.set(s.sessionDate, (dateCounts.get(s.sessionDate) ?? 0) + 1);
  }

  const dateSeen = new Map();
  const columns = completedSessions.map((session) => {
    const countOnDate = dateCounts.get(session.sessionDate) ?? 1;
    const seq = (dateSeen.get(session.sessionDate) ?? 0) + 1;
    dateSeen.set(session.sessionDate, seq);

    const header =
      countOnDate > 1 ? `${session.sessionDate} (S${seq})` : session.sessionDate;
    return {
      sessionId: session.id,
      sessionDate: session.sessionDate,
      slotNumber: session.slotNumber,
      periodLabel: session.periodLabel ?? null,
      header,
    };
  });

  // Map records by `${sessionId}:${studentId}` for O(1) lookups at 500x60 scale.
  const completedSessionIds = new Set(completedSessions.map((s) => s.id));
  const recordLookup = new Map();
  const studentsInCompleted = new Set();

  for (const rec of records) {
    if (!completedSessionIds.has(rec.sessionId)) continue;
    recordLookup.set(`${rec.sessionId}:${rec.studentId}`, rec.status ?? null);
    studentsInCompleted.add(rec.studentId);
  }

  // Also include inactive students who appear in any session history (`hasHistory` or present in records).
  const orderedStudents = students
    .filter((st) => st.isActive === 1 || studentsInCompleted.has(st.id) || st.hasHistory)
    .sort((a, b) => {
      if (typeof a.sortOrder === 'number' && typeof b.sortOrder === 'number' && a.sortOrder !== b.sortOrder) {
        return a.sortOrder - b.sortOrder;
      }
      return compareRollNo(a.rollNo, b.rollNo);
    });

  const rows = orderedStudents.map((student) => {
    let present = 0;
    let absent = 0;
    const statuses = columns.map((col) => {
      const status = recordLookup.get(`${col.sessionId}:${student.id}`) ?? null;
      if (status === ATTENDANCE_STATUS.PRESENT) present += 1;
      else if (status === ATTENDANCE_STATUS.ABSENT) absent += 1;
      return status;
    });
    const totalMarked = present + absent;
    const percentage = computePercentage(present, absent);

    return {
      studentId: student.id,
      rollNo: student.rollNo,
      usn: student.usn,
      name: student.name,
      isActive: student.isActive,
      statusLabel: student.isActive === 1 ? 'Active' : 'Inactive',
      statuses,
      present,
      absent,
      totalMarked,
      percentage,
    };
  });

  return {
    subject,
    columns,
    rows,
  };
}

/**
 * Builds the cross-subject Summary sheet model.
 */
export function buildSummarySheet({ students, subjectMatrices }) {
  const rowLookupBySubject = subjectMatrices.map((matrix) => {
    const map = new Map();
    for (const r of matrix.rows) {
      map.set(r.studentId, r);
    }
    return { subject: matrix.subject, sheetName: matrix.sheetName ?? matrix.subject.name, map };
  });

  const orderedStudents = [...students].sort((a, b) => {
    if (typeof a.sortOrder === 'number' && typeof b.sortOrder === 'number' && a.sortOrder !== b.sortOrder) {
      return a.sortOrder - b.sortOrder;
    }
    return compareRollNo(a.rollNo, b.rollNo);
  });

  const rows = orderedStudents.map((student) => {
    let overallPresent = 0;
    let overallAbsent = 0;

    const subjectStats = rowLookupBySubject.map(({ subject, map }) => {
      const row = map.get(student.id);
      const present = row?.present ?? 0;
      const absent = row?.absent ?? 0;
      overallPresent += present;
      overallAbsent += absent;
      return {
        subjectId: subject.id,
        present,
        absent,
        totalMarked: present + absent,
        percentage: computePercentage(present, absent),
      };
    });

    const overallTotal = overallPresent + overallAbsent;
    return {
      studentId: student.id,
      rollNo: student.rollNo,
      usn: student.usn,
      name: student.name,
      isActive: student.isActive,
      statusLabel: student.isActive === 1 ? 'Active' : 'Inactive',
      subjectStats,
      overallPresent,
      overallAbsent,
      overallTotal,
      overallPercentage: computePercentage(overallPresent, overallAbsent),
    };
  });

  return {
    subjects: subjectMatrices.map((m) => ({
      id: m.subject.id,
      name: m.subject.name,
      code: m.subject.code ?? null,
      sheetName: m.sheetName ?? m.subject.name,
    })),
    rows,
  };
}

/**
 * Builds the Session Log including ALL session statuses for full audit transparency.
 */
export function buildSessionLog({ subjects, sessions, records }) {
  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const countsBySession = new Map();

  for (const rec of records) {
    let counts = countsBySession.get(rec.sessionId);
    if (!counts) {
      counts = { present: 0, absent: 0, unmarked: 0, total: 0 };
      countsBySession.set(rec.sessionId, counts);
    }
    counts.total += 1;
    if (rec.status === ATTENDANCE_STATUS.PRESENT) counts.present += 1;
    else if (rec.status === ATTENDANCE_STATUS.ABSENT) counts.absent += 1;
    else counts.unmarked += 1;
  }

  return [...sessions]
    .sort((a, b) => {
      if (a.sessionDate !== b.sessionDate) return a.sessionDate.localeCompare(b.sessionDate);
      if (a.slotNumber !== b.slotNumber) return a.slotNumber - b.slotNumber;
      return a.id - b.id;
    })
    .map((s) => {
      const counts = countsBySession.get(s.id) ?? {
        present: 0,
        absent: 0,
        unmarked: 0,
        total: s.totalStudents ?? 0,
      };
      return {
        sessionId: s.id,
        subjectId: s.subjectId,
        subjectName: subjectById.get(s.subjectId)?.name ?? '',
        sessionDate: s.sessionDate,
        slotNumber: s.slotNumber,
        periodLabel: s.periodLabel ?? '',
        status: s.status,
        present: counts.present,
        absent: counts.absent,
        unmarked: counts.unmarked,
        total: counts.total,
        startedAt: s.startedAt ?? '',
        submittedAt: s.submittedAt ?? '',
        cancelReason: s.cancelReason ?? '',
      };
    });
}

/**
 * Builds the append-only Change Log from attendance_events.
 */
export function buildChangeLog({ subjects, sessions, students, events }) {
  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const studentById = new Map(students.map((st) => [st.id, st]));

  return [...events]
    .sort((a, b) => a.id - b.id)
    .map((ev) => {
      const session = sessionById.get(ev.sessionId);
      const subject = session ? subjectById.get(session.subjectId) : null;
      const student = studentById.get(ev.studentId);
      return {
        eventId: ev.id,
        sessionDate: session?.sessionDate ?? '',
        subjectName: subject?.name ?? '',
        sessionId: ev.sessionId,
        rollNo: student?.rollNo ?? '',
        usn: student?.usn ?? '',
        studentName: student?.name ?? '',
        previousStatus: ev.previousStatus ?? '',
        newStatus: ev.newStatus ?? '',
        source: ev.source ?? '',
        reason: ev.reason ?? '',
        createdAt: ev.createdAt ?? '',
      };
    });
}

/**
 * Builds the complete workbook data model (all 6 sheet types) with unique sanitized sheet names.
 */
export function buildExportWorkbookModel(exportData) {
  const { meta, students, subjects, sessions, records, events } = exportData;
  const usedSheetNames = new Set();

  const fixedSheets = {
    readme: sanitizeSheetName('README', usedSheetNames),
    studentMaster: sanitizeSheetName('Student Master', usedSheetNames),
  };

  const subjectMatrices = subjects.map((subject) => {
    const matrix = buildSubjectMatrix({ subject, students, sessions, records });
    return {
      ...matrix,
      sheetName: sanitizeSheetName(subject.name, usedSheetNames),
    };
  });

  fixedSheets.summary = sanitizeSheetName('Summary', usedSheetNames);
  fixedSheets.sessionLog = sanitizeSheetName('Session Log', usedSheetNames);
  fixedSheets.changeLog = sanitizeSheetName('Change Log', usedSheetNames);

  const studentMasterRows = [...students]
    .sort((a, b) => {
      if (typeof a.sortOrder === 'number' && typeof b.sortOrder === 'number' && a.sortOrder !== b.sortOrder) {
        return a.sortOrder - b.sortOrder;
      }
      return compareRollNo(a.rollNo, b.rollNo);
    })
    .map((st) => ({
      rollNo: st.rollNo,
      usn: st.usn,
      name: st.name,
      statusLabel: st.isActive === 1 ? 'Active' : 'Inactive',
      sortOrder: st.sortOrder,
    }));

  const summary = buildSummarySheet({ students, subjectMatrices });
  const sessionLog = buildSessionLog({ subjects, sessions, records });
  const changeLog = buildChangeLog({ subjects, sessions, students, events });

  const sheetNames = [
    fixedSheets.readme,
    fixedSheets.studentMaster,
    ...subjectMatrices.map((m) => m.sheetName),
    fixedSheets.summary,
    fixedSheets.sessionLog,
    fixedSheets.changeLog,
  ];

  return {
    meta,
    fixedSheets,
    studentMasterRows,
    subjectMatrices,
    summary,
    sessionLog,
    changeLog,
    sheetNames,
  };
}
