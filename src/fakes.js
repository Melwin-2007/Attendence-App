/**
 * In-memory fake implementation of all CONTRACT_METHODS seeded with CSE-A(3rd SEM),
 * subject JAVA, and the 74 students from students.txt (63 regular, 9 Lateral Entry, 2 COC).
 * Used by the browser preview (src/services.web.js) and contract tests.
 */
import {
  ACTION_TYPE,
  ATTENDANCE_STATUS,
  ERROR_CODES,
  EVENT_SOURCE,
  SESSION_STATUS,
  UNFINISHED_SESSION_STATUSES,
  err,
  ok,
} from './contracts';
import { getLocalDateString } from './utils/localDate';
import { compareRollNo, normalizeTextKey, normalizeUsn } from './utils/naturalSort';

const SEEDED_STUDENTS = Object.freeze([
  { rollNo: '001', usn: '2VX25CS001', name: 'Abhijeet M' },
  { rollNo: '002', usn: '2VX25CS002', name: 'Abhishek' },
  { rollNo: '003', usn: '2VX25CS003', name: 'Abhishek Sajjan' },
  { rollNo: '004', usn: '2VX25CS004', name: 'Aditya Patange' },
  { rollNo: '005', usn: '2VX25CS005', name: 'Afriya Pathan' },
  { rollNo: '006', usn: '2VX25CS006', name: 'Aishwarya' },
  { rollNo: '007', usn: '2VX25CS007', name: 'Aishwarya M' },
  { rollNo: '008', usn: '2VX25CS008', name: 'Aishwarya Mahaligeshwaramath' },
  { rollNo: '009', usn: '2VX25CS009', name: 'Akash G' },
  { rollNo: '010', usn: '2VX25CS010', name: 'Akash Papti' },
  { rollNo: '011', usn: '2VX25CS011', name: 'Anuja Varkal' },
  { rollNo: '012', usn: '2VX25CS012', name: 'Anuradha patil' },
  { rollNo: '013', usn: '2VX25CS013', name: 'Babita' },
  { rollNo: '014', usn: '2VX25CS014', name: 'Basangouda Choudri' },
  { rollNo: '015', usn: '2VX25CS015', name: 'Bhagyashree Hadpad' },
  { rollNo: '016', usn: '2VX25CS016', name: 'Bhagyashree Sonegar' },
  { rollNo: '017', usn: '2VX25CS017', name: 'Bhagyesh Hatti' },
  { rollNo: '018', usn: '2VX25CS018', name: 'Bhavana Dhanavant' },
  { rollNo: '019', usn: '2VX25CS019', name: 'Bhoomika Morade' },
  { rollNo: '020', usn: '2VX25CS020', name: 'Bushra Jangali' },
  { rollNo: '021', usn: '2VX25CS021', name: 'C Nikhil' },
  { rollNo: '022', usn: '2VX25CS022', name: 'Dasaraju Piyushini' },
  { rollNo: '023', usn: '2VX25CS023', name: 'Gundamma Hosagoudar' },
  { rollNo: '024', usn: '2VX25CS024', name: 'Harish' },
  { rollNo: '025', usn: '2VX25CS025', name: 'Hemant' },
  { rollNo: '026', usn: '2VX25CS026', name: 'Hoorbanu Morab' },
  { rollNo: '027', usn: '2VX25CS027', name: 'K Bhoomika' },
  { rollNo: '028', usn: '2VX25CS028', name: 'kadambari chalavadi' },
  { rollNo: '029', usn: '2VX25CS029', name: 'kalyanreddy' },
  { rollNo: '030', usn: '2VX25CS030', name: 'Karthik s h' },
  { rollNo: '031', usn: '2VX25CS031', name: 'Kavya Hanumantappa Haigar' },
  { rollNo: '032', usn: '2VX25CS032', name: 'Keerti Ganiwaddar' },
  { rollNo: '033', usn: '2VX25CS033', name: 'Krutika' },
  { rollNo: '035', usn: '2VX25CS035', name: 'Madhu Ashok Kariyappanavar' },
  { rollNo: '036', usn: '2VX25CS036', name: 'Mahalaxmi Ravi Bhandari' },
  { rollNo: '037', usn: '2VX25CS037', name: 'Mamakka Ashok Mulgunda' },
  { rollNo: '038', usn: '2VX25CS038', name: 'Manjistha Sudhir Khalwadekar' },
  { rollNo: '039', usn: '2VX25CS039', name: 'Melwin Fernandes' },
  { rollNo: '040', usn: '2VX25CS040', name: 'Monika jadhav' },
  { rollNo: '041', usn: '2VX25CS041', name: 'Nagaraj' },
  { rollNo: '042', usn: '2VX25CS042', name: 'Neelakant Saravi' },
  { rollNo: '043', usn: '2VX25CS043', name: 'Neha Gaikwad' },
  { rollNo: '046', usn: '2VX25CS046', name: 'Nirmala Chavan' },
  { rollNo: '047', usn: '2VX25CS047', name: 'Pavitra' },
  { rollNo: '048', usn: '2VX25CS048', name: 'Payal Dubey' },
  { rollNo: '049', usn: '2VX25CS049', name: 'Poornima Rathod' },
  { rollNo: '050', usn: '2VX25CS050', name: 'Pradeep Pattanashetti' },
  { rollNo: '051', usn: '2VX25CS051', name: 'Pragati P' },
  { rollNo: '052', usn: '2VX25CS052', name: 'Prajwal C' },
  { rollNo: '053', usn: '2VX25CS053', name: 'Pramod Hunasikatti' },
  { rollNo: '054', usn: '2VX25CS054', name: 'Pranav Jagtap' },
  { rollNo: '055', usn: '2VX25CS055', name: 'Preeti Ningappa Ramagonda' },
  { rollNo: '056', usn: '2VX25CS056', name: 'Pritam Shetty' },
  { rollNo: '057', usn: '2VX25CS057', name: 'Pushpa chavan' },
  { rollNo: '058', usn: '2VX25CS058', name: 'Puttaraj P' },
  { rollNo: '059', usn: '2VX25CS059', name: 'Radhika Halingali' },
  { rollNo: '060', usn: '2VX25CS060', name: 'Radhika Dandappanavar' },
  { rollNo: '061', usn: '2VX25CS061', name: 'Raghavendra Ambiger' },
  { rollNo: '062', usn: '2VX25CS062', name: 'Rakshita K' },
  { rollNo: '127', usn: '2VX25CS127', name: 'Bhakti Nandkumar Kulam' },
  { rollNo: '129', usn: '2VX25CS129', name: 'Kiran Chavan' },
  { rollNo: '130', usn: '2VX25CS130', name: 'Lubna Pathan' },
  { rollNo: '133', usn: '2VX25CS133', name: 'Samarth C' },
  { rollNo: 'LE-01', usn: 'LATERAL-01', name: 'Chandu Honnolli' },
  { rollNo: 'LE-02', usn: 'LATERAL-02', name: 'Gouri Hosmani' },
  { rollNo: 'LE-03', usn: 'LATERAL-03', name: 'Gurudatta Ginde' },
  { rollNo: 'LE-04', usn: 'LATERAL-04', name: 'Hafsa Sayed' },
  { rollNo: 'LE-05', usn: 'LATERAL-05', name: 'Kadesh' },
  { rollNo: 'LE-06', usn: 'LATERAL-06', name: 'Madhvi Lohar' },
  { rollNo: 'LE-07', usn: 'LATERAL-07', name: 'Mohammed Shihaan Patel' },
  { rollNo: 'LE-08', usn: 'LATERAL-08', name: 'Pooja Bhusannavar' },
  { rollNo: 'LE-09', usn: 'LATERAL-09', name: 'Prasad Bannur' },
  { rollNo: 'COC-01', usn: 'COC-01', name: 'BhushanPrasad' },
  { rollNo: 'COC-02', usn: 'COC-02', name: 'Suleman Ibrahim Mulla' },
]);

function createInitialState() {
  const now = new Date().toISOString();

  return {
    nextId: {
      year: 2,
      semester: 2,
      class: 2,
      subject: 2,
      student: SEEDED_STUDENTS.length + 1,
      session: 1,
      record: 1,
      action: 1,
      event: 1,
    },
    academicYears: [
      { id: 1, name: '2026-27', nameNormalized: '2026-27', isActive: 1, createdAt: now },
    ],
    semesters: [
      { id: 1, academicYearId: 1, name: 'Sem 3', nameNormalized: 'sem 3', sortOrder: 0, createdAt: now },
    ],
    classes: [
      { id: 1, semesterId: 1, name: 'CSE-A(3rd SEM)', nameNormalized: 'cse-a(3rd sem)', createdAt: now },
    ],
    subjects: [
      { id: 1, classId: 1, name: 'JAVA', code: null, nameNormalized: 'java', isActive: 1, createdAt: now },
    ],
    students: SEEDED_STUDENTS.map((student, idx) => ({
      id: idx + 1,
      classId: 1,
      rollNo: student.rollNo,
      usn: student.usn,
      name: student.name,
      sortOrder: idx,
      isActive: 1,
      createdAt: now,
      updatedAt: now,
    })),
    sessions: [],
    records: [],
    actions: [],
    events: [],
    lastBackupSnapshot: null,
  };
}

let state = createInitialState();

export function resetFakeState() {
  state = createInitialState();
}

function getCounts(sessionId) {
  const rows = state.records.filter((r) => r.sessionId === sessionId);
  let present = 0;
  let absent = 0;
  let unmarked = 0;
  for (const row of rows) {
    if (row.status === ATTENDANCE_STATUS.PRESENT) present += 1;
    else if (row.status === ATTENDANCE_STATUS.ABSENT) absent += 1;
    else unmarked += 1;
  }
  return { present, absent, unmarked, total: rows.length };
}

function getOrderedRecords(sessionId) {
  return state.records
    .filter((r) => r.sessionId === sessionId)
    .sort((a, b) => a.sortOrderSnapshot - b.sortOrderSnapshot);
}

function canUndoSession(sessionId) {
  return state.actions.some(
    (a) => a.sessionId === sessionId && a.actionType === ACTION_TYPE.MARK && a.isUndone === 0
  );
}

function buildCurrentRecord(session) {
  const ordered = getOrderedRecords(session.id);
  return ordered[session.currentPosition] ?? null;
}

function getTableCounts() {
  return {
    academicYears: state.academicYears.length,
    semesters: state.semesters.length,
    classes: state.classes.length,
    subjects: state.subjects.length,
    students: state.students.length,
    sessions: state.sessions.length,
    records: state.records.length,
    events: state.events.length,
  };
}

// --- Setup ---

export async function createAcademicYear({ name }) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Academic year name is required.');
  }
  const key = normalizeTextKey(trimmed);
  if (state.academicYears.some((y) => y.nameNormalized === key)) {
    return err(ERROR_CODES.DUPLICATE_NAME, `Academic year "${trimmed}" already exists.`);
  }
  const item = {
    id: state.nextId.year++,
    name: trimmed,
    nameNormalized: key,
    isActive: 1,
    createdAt: new Date().toISOString(),
  };
  state.academicYears.push(item);
  return ok({ ...item });
}

export async function listAcademicYears() {
  return ok(state.academicYears.map((y) => ({ ...y })));
}

export async function createSemester({ academicYearId, name }) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Semester name is required.');
  }
  if (!state.academicYears.some((y) => y.id === academicYearId)) {
    return err(ERROR_CODES.NOT_FOUND, 'Academic year not found.');
  }
  const key = normalizeTextKey(trimmed);
  if (
    state.semesters.some(
      (s) => s.academicYearId === academicYearId && s.nameNormalized === key
    )
  ) {
    return err(ERROR_CODES.DUPLICATE_NAME, `Semester "${trimmed}" already exists in this year.`);
  }
  const sortOrder = state.semesters.filter((s) => s.academicYearId === academicYearId).length;
  const item = {
    id: state.nextId.semester++,
    academicYearId,
    name: trimmed,
    nameNormalized: key,
    sortOrder,
    createdAt: new Date().toISOString(),
  };
  state.semesters.push(item);
  return ok({ ...item });
}

export async function listSemesters({ academicYearId } = {}) {
  const list = academicYearId
    ? state.semesters.filter((s) => s.academicYearId === academicYearId)
    : state.semesters;
  return ok(list.map((s) => ({ ...s })));
}

export async function createClass({ semesterId, name }) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Class name is required.');
  }
  if (!state.semesters.some((s) => s.id === semesterId)) {
    return err(ERROR_CODES.NOT_FOUND, 'Semester not found.');
  }
  const key = normalizeTextKey(trimmed);
  if (state.classes.some((c) => c.semesterId === semesterId && c.nameNormalized === key)) {
    return err(ERROR_CODES.DUPLICATE_NAME, `Class "${trimmed}" already exists in this semester.`);
  }
  const item = {
    id: state.nextId.class++,
    semesterId,
    name: trimmed,
    nameNormalized: key,
    createdAt: new Date().toISOString(),
  };
  state.classes.push(item);
  return ok({ ...item });
}

export async function listClasses({ semesterId } = {}) {
  const list = semesterId
    ? state.classes.filter((c) => c.semesterId === semesterId)
    : state.classes;
  return ok(list.map((c) => ({ ...c })));
}

export async function createSubject({ classId, name, code = null }) {
  const trimmed = String(name ?? '').trim();
  if (!trimmed) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Subject name is required.');
  }
  if (!state.classes.some((c) => c.id === classId)) {
    return err(ERROR_CODES.NOT_FOUND, 'Class not found.');
  }
  const key = normalizeTextKey(trimmed);
  if (state.subjects.some((s) => s.classId === classId && s.nameNormalized === key)) {
    return err(ERROR_CODES.DUPLICATE_SUBJECT, `Subject "${trimmed}" already exists in this class.`);
  }
  const item = {
    id: state.nextId.subject++,
    classId,
    name: trimmed,
    code: code ? String(code).trim() : null,
    nameNormalized: key,
    isActive: 1,
    createdAt: new Date().toISOString(),
  };
  state.subjects.push(item);
  return ok({ ...item });
}

export async function listSubjects({ classId } = {}) {
  const list = classId
    ? state.subjects.filter((s) => s.classId === classId)
    : state.subjects;
  return ok(list.map((s) => ({ ...s })));
}

// --- Roster ---

export async function listStudents({ classId, includeInactive = false }) {
  const list = state.students
    .filter((s) => s.classId === classId && (includeInactive || s.isActive === 1))
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return ok(list.map((s) => ({ ...s })));
}

export async function upsertRoster({ classId, students, mode = 'replace' }) {
  if (!state.classes.some((c) => c.id === classId)) {
    return err(ERROR_CODES.NOT_FOUND, 'Class not found.');
  }
  if (!Array.isArray(students)) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Students list must be an array.');
  }

  const now = new Date().toISOString();
  const seenRolls = new Set();
  const seenUsns = new Set();
  const normalized = [];

  for (const raw of students) {
    const rollNo = String(raw.rollNo ?? '').trim();
    const usn = normalizeUsn(raw.usn);
    const name = String(raw.name ?? '').trim();
    if (!rollNo || !usn || !name) {
      return err(ERROR_CODES.VALIDATION_ERROR, 'Every student must have rollNo, usn, and name.');
    }
    if (seenRolls.has(rollNo)) {
      return err(ERROR_CODES.DUPLICATE_ROLL, `Duplicate roll number "${rollNo}".`);
    }
    if (seenUsns.has(usn)) {
      return err(ERROR_CODES.DUPLICATE_USN, `Duplicate USN "${usn}".`);
    }
    seenRolls.add(rollNo);
    seenUsns.add(usn);
    normalized.push({ rollNo, usn, name });
  }

  normalized.sort((a, b) => compareRollNo(a.rollNo, b.rollNo));

  const classStudents = state.students.filter((s) => s.classId === classId);
  let added = 0;
  let updated = 0;
  let deactivated = 0;
  let reactivated = 0;

  const incomingUsns = new Set(normalized.map((s) => s.usn));

  for (const entry of normalized) {
    const existing = classStudents.find((s) => s.usn === entry.usn);
    if (existing) {
      if (existing.isActive === 0) {
        existing.isActive = 1;
        reactivated += 1;
      } else {
        updated += 1;
      }
      existing.rollNo = entry.rollNo;
      existing.name = entry.name;
      existing.updatedAt = now;
    } else {
      const created = {
        id: state.nextId.student++,
        classId,
        rollNo: entry.rollNo,
        usn: entry.usn,
        name: entry.name,
        sortOrder: 0,
        isActive: 1,
        createdAt: now,
        updatedAt: now,
      };
      state.students.push(created);
      classStudents.push(created);
      added += 1;
    }
  }

  if (mode === 'replace') {
    for (const s of classStudents) {
      if (s.isActive === 1 && !incomingUsns.has(s.usn)) {
        s.isActive = 0;
        s.updatedAt = now;
        deactivated += 1;
      }
    }
  }

  const orderedAll = state.students
    .filter((s) => s.classId === classId)
    .sort((a, b) => compareRollNo(a.rollNo, b.rollNo));
  orderedAll.forEach((s, idx) => {
    s.sortOrder = idx;
  });

  const totalActive = orderedAll.filter((s) => s.isActive === 1).length;
  return ok({ added, updated, deactivated, reactivated, totalActive });
}

// --- Import (Fake placeholders until M2 Member B integration) ---

export async function pickExcelFile() {
  return ok({ uri: 'fake://students_sample.xlsx', name: 'students_sample.xlsx', size: 12480 });
}

export async function previewStudentImport({ classId }) {
  const existingRosterCount = state.students.filter(
    (s) => s.classId === classId && s.isActive === 1
  ).length;
  return ok({
    validRows: [
      { rollNo: '001', usn: '1RV24CS001', name: 'Aarav Sharma' },
      { rollNo: '002', usn: '1RV24CS002', name: 'Diya Nair' },
    ],
    errors: [],
    warnings: [],
    detectedMapping: { rollNo: 0, usn: 1, name: 2 },
    needsManualMapping: false,
    existingRosterCount,
  });
}

export async function confirmStudentImport({ classId, validRows, mode = 'replace' }) {
  return upsertRoster({ classId, students: validRows, mode });
}

// --- Attendance Engine ---

export async function startSession({ classId, subjectId, sessionDate, periodLabel = null }) {
  if (!state.classes.some((c) => c.id === classId)) {
    return err(ERROR_CODES.NOT_FOUND, 'Class not found.');
  }
  if (!state.subjects.some((s) => s.id === subjectId && s.classId === classId)) {
    return err(ERROR_CODES.NOT_FOUND, 'Subject not found in this class.');
  }

  const existingUnfinished = state.sessions.find(
    (s) =>
      s.classId === classId &&
      s.subjectId === subjectId &&
      UNFINISHED_SESSION_STATUSES.includes(s.status)
  );
  if (existingUnfinished) {
    return err(
      ERROR_CODES.UNFINISHED_SESSION_EXISTS,
      'Finish or cancel the current session for this subject before starting a new one.',
      { sessionId: existingUnfinished.id }
    );
  }

  const activeStudents = state.students
    .filter((s) => s.classId === classId && s.isActive === 1)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (activeStudents.length === 0) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Import students into this class before starting roll call.');
  }

  const dateStr = sessionDate || getLocalDateString();
  const sameDayCount = state.sessions.filter(
    (s) => s.classId === classId && s.subjectId === subjectId && s.sessionDate === dateStr
  ).length;
  const now = new Date().toISOString();

  const session = {
    id: state.nextId.session++,
    classId,
    subjectId,
    sessionDate: dateStr,
    slotNumber: sameDayCount + 1,
    periodLabel,
    status: SESSION_STATUS.IN_PROGRESS,
    currentPosition: 0,
    totalStudents: activeStudents.length,
    startedAt: now,
    pausedAt: null,
    submittedAt: null,
    cancelledAt: null,
    cancelReason: null,
    updatedAt: now,
  };
  state.sessions.push(session);

  activeStudents.forEach((student, idx) => {
    state.records.push({
      id: state.nextId.record++,
      sessionId: session.id,
      studentId: student.id,
      rollNoSnapshot: student.rollNo,
      usnSnapshot: student.usn,
      nameSnapshot: student.name,
      sortOrderSnapshot: idx,
      status: null,
      markedAt: null,
      updatedAt: now,
    });
  });

  return ok({
    session: { ...session },
    currentRecord: { ...buildCurrentRecord(session) },
    counts: getCounts(session.id),
  });
}

export async function getSessionState({ sessionId }) {
  const session = state.sessions.find((s) => s.id === sessionId);
  if (!session) {
    return err(ERROR_CODES.NOT_FOUND, 'Session not found.');
  }
  const current = buildCurrentRecord(session);
  return ok({
    session: { ...session },
    currentRecord: current ? { ...current } : null,
    records: getOrderedRecords(sessionId).map((r) => ({ ...r })),
    counts: getCounts(sessionId),
    canUndo: canUndoSession(sessionId),
  });
}

export async function markStudent({
  sessionId,
  recordId,
  status,
  expectedPosition,
  requestId = null,
}) {
  const session = state.sessions.find((s) => s.id === sessionId);
  if (!session) {
    return err(ERROR_CODES.NOT_FOUND, 'Session not found.');
  }
  if (session.status !== SESSION_STATUS.IN_PROGRESS) {
    return err(ERROR_CODES.INVALID_STATE, `Cannot mark when session status is ${session.status}.`);
  }
  if (status !== ATTENDANCE_STATUS.PRESENT && status !== ATTENDANCE_STATUS.ABSENT) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'Status must be P or A.');
  }
  if (
    requestId &&
    state.actions.some((a) => a.sessionId === sessionId && a.requestId === requestId)
  ) {
    return err(ERROR_CODES.DOUBLE_TAP_REJECTED, 'Duplicate tap ignored.');
  }
  if (
    expectedPosition !== undefined &&
    session.currentPosition !== expectedPosition
  ) {
    return err(ERROR_CODES.DOUBLE_TAP_REJECTED, 'This tap was already processed.');
  }

  const record = state.records.find((r) => r.id === recordId && r.sessionId === sessionId);
  if (!record) {
    return err(ERROR_CODES.NOT_FOUND, 'Student record not found in this session.');
  }
  if (record.status !== null) {
    return err(ERROR_CODES.DOUBLE_TAP_REJECTED, 'Student is already marked. Use Review to change.');
  }

  const now = new Date().toISOString();
  const previousPosition = session.currentPosition;
  const nextPosition = previousPosition + 1;

  record.status = status;
  record.markedAt = now;
  record.updatedAt = now;

  session.currentPosition = nextPosition;
  if (nextPosition >= session.totalStudents) {
    session.status = SESSION_STATUS.REVIEW;
  }
  session.updatedAt = now;

  state.actions.push({
    id: state.nextId.action++,
    sessionId,
    recordId,
    actionType: ACTION_TYPE.MARK,
    previousStatus: null,
    newStatus: status,
    previousPosition,
    newPosition: nextPosition,
    reason: null,
    isUndone: 0,
    requestId,
    createdAt: now,
  });

  const current = buildCurrentRecord(session);
  return ok({
    session: { ...session },
    currentRecord: current ? { ...current } : null,
    counts: getCounts(sessionId),
    canUndo: canUndoSession(sessionId),
  });
}

export async function undoLastAction({ sessionId }) {
  const session = state.sessions.find((s) => s.id === sessionId);
  if (!session) {
    return err(ERROR_CODES.NOT_FOUND, 'Session not found.');
  }
  if (
    session.status !== SESSION_STATUS.IN_PROGRESS &&
    session.status !== SESSION_STATUS.REVIEW
  ) {
    return err(ERROR_CODES.INVALID_STATE, `Cannot undo when session status is ${session.status}.`);
  }

  const action = [...state.actions]
    .reverse()
    .find(
      (a) => a.sessionId === sessionId && a.actionType === ACTION_TYPE.MARK && a.isUndone === 0
    );
  if (!action) {
    return err(ERROR_CODES.INVALID_STATE, 'Nothing to undo.');
  }

  const record = state.records.find((r) => r.id === action.recordId);
  const now = new Date().toISOString();
  const prevStatus = record.status;

  if (prevStatus !== null) {
    state.events.push({
      id: state.nextId.event++,
      sessionId,
      recordId: record.id,
      studentId: record.studentId,
      previousStatus: prevStatus,
      newStatus: action.previousStatus,
      source: EVENT_SOURCE.UNDO,
      reason: 'Undo last mark',
      createdAt: now,
    });
  }

  record.status = action.previousStatus;
  record.markedAt = null;
  record.updatedAt = now;
  action.isUndone = 1;

  session.currentPosition = action.previousPosition;
  session.status = SESSION_STATUS.IN_PROGRESS;
  session.updatedAt = now;

  return ok({
    session: { ...session },
    currentRecord: { ...record },
    undoneRecord: { ...record },
    counts: getCounts(sessionId),
    canUndo: canUndoSession(sessionId),
  });
}

export async function pauseSession({ sessionId }) {
  const session = state.sessions.find((s) => s.id === sessionId);
  if (!session) return err(ERROR_CODES.NOT_FOUND, 'Session not found.');
  if (session.status !== SESSION_STATUS.IN_PROGRESS) {
    return err(ERROR_CODES.INVALID_STATE, 'Only an in-progress session can be paused.');
  }
  const now = new Date().toISOString();
  session.status = SESSION_STATUS.PAUSED;
  session.pausedAt = now;
  session.updatedAt = now;
  return ok({ session: { ...session } });
}

export async function resumeSession({ sessionId }) {
  const session = state.sessions.find((s) => s.id === sessionId);
  if (!session) return err(ERROR_CODES.NOT_FOUND, 'Session not found.');
  if (
    session.status !== SESSION_STATUS.PAUSED &&
    session.status !== SESSION_STATUS.IN_PROGRESS &&
    session.status !== SESSION_STATUS.REVIEW
  ) {
    return err(ERROR_CODES.INVALID_STATE, `Cannot resume a ${session.status} session.`);
  }
  const now = new Date().toISOString();
  if (session.status === SESSION_STATUS.PAUSED) {
    session.status = SESSION_STATUS.IN_PROGRESS;
  }
  session.pausedAt = null;
  session.updatedAt = now;
  const current = buildCurrentRecord(session);
  return ok({
    session: { ...session },
    currentRecord: current ? { ...current } : null,
    counts: getCounts(sessionId),
    canUndo: canUndoSession(sessionId),
  });
}

export async function goToReview({ sessionId }) {
  const session = state.sessions.find((s) => s.id === sessionId);
  if (!session) return err(ERROR_CODES.NOT_FOUND, 'Session not found.');
  if (!UNFINISHED_SESSION_STATUSES.includes(session.status)) {
    return err(ERROR_CODES.INVALID_STATE, `Cannot open review for a ${session.status} session.`);
  }
  session.status = SESSION_STATUS.REVIEW;
  session.updatedAt = new Date().toISOString();
  return ok({
    session: { ...session },
    records: getOrderedRecords(sessionId).map((r) => ({ ...r })),
    counts: getCounts(sessionId),
    canUndo: canUndoSession(sessionId),
  });
}

export async function correctRecord({ sessionId, recordId, newStatus, reason = '', source }) {
  const session = state.sessions.find((s) => s.id === sessionId);
  if (!session) return err(ERROR_CODES.NOT_FOUND, 'Session not found.');
  if (session.status === SESSION_STATUS.CANCELLED) {
    return err(ERROR_CODES.INVALID_STATE, 'Cannot correct a cancelled session.');
  }
  if (newStatus !== ATTENDANCE_STATUS.PRESENT && newStatus !== ATTENDANCE_STATUS.ABSENT) {
    return err(ERROR_CODES.VALIDATION_ERROR, 'New status must be P or A.');
  }
  const trimmedReason = String(reason ?? '').trim();
  if (session.status === SESSION_STATUS.COMPLETED && !trimmedReason) {
    return err(ERROR_CODES.REASON_REQUIRED, 'A reason is required to change submitted attendance.');
  }

  const record = state.records.find((r) => r.id === recordId && r.sessionId === sessionId);
  if (!record) return err(ERROR_CODES.NOT_FOUND, 'Record not found in this session.');

  const now = new Date().toISOString();
  const previousStatus = record.status;
  let event = null;

  if (previousStatus !== null && previousStatus !== newStatus) {
    event = {
      id: state.nextId.event++,
      sessionId,
      recordId,
      studentId: record.studentId,
      previousStatus,
      newStatus,
      source:
        source ||
        (session.status === SESSION_STATUS.COMPLETED
          ? EVENT_SOURCE.HISTORY_CORRECT
          : EVENT_SOURCE.REVIEW_CORRECT),
      reason: trimmedReason || null,
      createdAt: now,
    };
    state.events.push(event);
  }

  record.status = newStatus;
  record.markedAt = record.markedAt || now;
  record.updatedAt = now;
  session.updatedAt = now;

  return ok({
    record: { ...record },
    event: event ? { ...event } : null,
    counts: getCounts(sessionId),
  });
}

export async function submitSession({ sessionId, allowUnmarked = false }) {
  const session = state.sessions.find((s) => s.id === sessionId);
  if (!session) return err(ERROR_CODES.NOT_FOUND, 'Session not found.');
  if (session.status !== SESSION_STATUS.REVIEW) {
    return err(ERROR_CODES.INVALID_STATE, 'Move to Review before submitting.');
  }

  const counts = getCounts(sessionId);
  if (counts.unmarked > 0 && !allowUnmarked) {
    return err(
      ERROR_CODES.UNMARKED_CONFIRMATION_REQUIRED,
      `${counts.unmarked} student(s) are unmarked and will stay blank (not Absent). Confirm to submit.`,
      { unmarkedCount: counts.unmarked }
    );
  }

  const now = new Date().toISOString();
  session.status = SESSION_STATUS.COMPLETED;
  session.submittedAt = now;
  session.updatedAt = now;
  return ok({ session: { ...session }, counts });
}

export async function cancelSession({ sessionId, reason = '' }) {
  const session = state.sessions.find((s) => s.id === sessionId);
  if (!session) return err(ERROR_CODES.NOT_FOUND, 'Session not found.');
  if (!UNFINISHED_SESSION_STATUSES.includes(session.status)) {
    return err(ERROR_CODES.INVALID_STATE, `Cannot cancel a ${session.status} session.`);
  }
  const now = new Date().toISOString();
  session.status = SESSION_STATUS.CANCELLED;
  session.cancelledAt = now;
  session.cancelReason = String(reason ?? '').trim() || null;
  session.updatedAt = now;
  return ok({ session: { ...session } });
}

// --- Recovery & History ---

export async function findUnfinishedSessions() {
  const list = state.sessions
    .filter((s) => UNFINISHED_SESSION_STATUSES.includes(s.status))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((s) => {
      const cls = state.classes.find((c) => c.id === s.classId);
      const subj = state.subjects.find((x) => x.id === s.subjectId);
      return {
        session: { ...s },
        className: cls?.name ?? '',
        subjectName: subj?.name ?? '',
        counts: getCounts(s.id),
      };
    });
  return ok(list);
}

export async function listSessionHistory({
  classId,
  subjectId,
  includeCancelled = true,
} = {}) {
  const list = state.sessions
    .filter((s) => (!classId || s.classId === classId))
    .filter((s) => (!subjectId || s.subjectId === subjectId))
    .filter((s) => includeCancelled || s.status !== SESSION_STATUS.CANCELLED)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((s) => {
      const subj = state.subjects.find((x) => x.id === s.subjectId);
      return {
        ...s,
        subjectName: subj?.name ?? '',
        counts: getCounts(s.id),
      };
    });
  return ok(list);
}

export async function getStudentPercentages({ classId, subjectId = null }) {
  const completedIds = new Set(
    state.sessions
      .filter(
        (s) =>
          s.classId === classId &&
          (!subjectId || s.subjectId === subjectId) &&
          s.status === SESSION_STATUS.COMPLETED
      )
      .map((s) => s.id)
  );

  const students = state.students
    .filter((s) => s.classId === classId)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const rows = [];
  for (const st of students) {
    const recs = state.records.filter(
      (r) => r.studentId === st.id && completedIds.has(r.sessionId)
    );
    const hasHistory = state.records.some((r) => r.studentId === st.id);
    if (st.isActive === 0 && !hasHistory) continue;

    let present = 0;
    let absent = 0;
    for (const r of recs) {
      if (r.status === ATTENDANCE_STATUS.PRESENT) present += 1;
      else if (r.status === ATTENDANCE_STATUS.ABSENT) absent += 1;
    }
    const denom = present + absent;
    rows.push({
      studentId: st.id,
      rollNo: st.rollNo,
      usn: st.usn,
      name: st.name,
      isActive: st.isActive,
      present,
      absent,
      percentage: denom === 0 ? null : (present / denom) * 100,
    });
  }
  return ok(rows);
}

export async function getChangeLog({ sessionId = null, classId = null, subjectId = null } = {}) {
  const list = [...state.events]
    .reverse()
    .map((ev) => {
      const session = state.sessions.find((s) => s.id === ev.sessionId);
      const record = state.records.find((r) => r.id === ev.recordId);
      const subj = state.subjects.find((x) => x.id === session?.subjectId);
      return {
        ...ev,
        classId: session?.classId ?? null,
        subjectId: session?.subjectId ?? null,
        subjectName: subj?.name ?? '',
        sessionDate: session?.sessionDate ?? '',
        rollNo: record?.rollNoSnapshot ?? '',
        usn: record?.usnSnapshot ?? '',
        studentName: record?.nameSnapshot ?? '',
      };
    })
    .filter((ev) => (!sessionId || ev.sessionId === sessionId))
    .filter((ev) => (!classId || ev.classId === classId))
    .filter((ev) => (!subjectId || ev.subjectId === subjectId));
  return ok(list);
}

// --- Export (Fake placeholders until M5) ---

export async function getClassSemesterExportData({ classId, semesterId }) {
  const cls = state.classes.find((c) => c.id === classId && c.semesterId === semesterId);
  if (!cls) return err(ERROR_CODES.NOT_FOUND, 'Class/semester not found.');
  const semester = state.semesters.find((s) => s.id === semesterId);
  const year = state.academicYears.find((y) => y.id === semester?.academicYearId);
  const sessions = state.sessions.filter((s) => s.classId === classId);
  const sessionIds = new Set(sessions.map((s) => s.id));
  const records = state.records.filter((r) => sessionIds.has(r.sessionId));
  const studentIdsWithHistory = new Set(records.map((r) => r.studentId));
  const students = state.students
    .filter((s) => s.classId === classId && (s.isActive === 1 || studentIdsWithHistory.has(s.id)))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return ok({
    meta: {
      academicYearName: year?.name ?? '',
      semesterName: semester?.name ?? '',
      className: cls.name,
      exportedAt: new Date().toISOString(),
      schemaVersion: 1,
    },
    students: students.map((s) => ({ ...s })),
    subjects: state.subjects.filter((s) => s.classId === classId).map((s) => ({ ...s })),
    sessions: sessions.map((s) => ({ ...s })),
    records: records.map((r) => ({ ...r })),
    events: state.events.filter((e) => sessionIds.has(e.sessionId)).map((e) => ({ ...e })),
  });
}

export async function exportClassSemesterWorkbook({ classId, semesterId }) {
  const dataResult = await getClassSemesterExportData({ classId, semesterId });
  if (!dataResult.ok) return dataResult;
  const dateStr = getLocalDateString();
  const fileName = `${dataResult.data.meta.className}_${dataResult.data.meta.semesterName}_Attendance_${dateStr}.xlsx`;
  return ok({
    fileUri: `fake://${fileName}`,
    fileName,
    byteSize: 24576,
    sheetNames: ['README', 'Student Master', 'Summary', 'Session Log', 'Change Log'],
  });
}

export async function shareFile({ fileUri }) {
  if (!fileUri) return err(ERROR_CODES.VALIDATION_ERROR, 'fileUri is required.');
  return ok({ shared: true });
}

// --- Backup (Fake placeholders until M6) ---

export async function createBackup() {
  state.lastBackupSnapshot = JSON.stringify(state);
  return ok({
    fileUri: `fake://backup_${getLocalDateString()}.db`,
    fileName: `attendance_backup_${getLocalDateString()}.db`,
    byteSize: state.lastBackupSnapshot.length,
    createdAt: new Date().toISOString(),
    counts: getTableCounts(),
  });
}

export async function inspectBackupFile({ fileUri }) {
  if (!fileUri || !state.lastBackupSnapshot) {
    return ok({
      valid: false,
      schemaVersion: null,
      counts: null,
      error: err(ERROR_CODES.FILE_INVALID, 'Fake backup not found.').error,
    });
  }
  const parsed = JSON.parse(state.lastBackupSnapshot);
  return ok({
    valid: true,
    schemaVersion: 1,
    counts: {
      academicYears: parsed.academicYears.length,
      semesters: parsed.semesters.length,
      classes: parsed.classes.length,
      subjects: parsed.subjects.length,
      students: parsed.students.length,
      sessions: parsed.sessions.length,
      records: parsed.records.length,
      events: parsed.events.length,
    },
    createdAt: new Date().toISOString(),
  });
}

export async function restoreBackup({ fileUri }) {
  if (!fileUri || !state.lastBackupSnapshot) {
    return err(ERROR_CODES.FILE_INVALID, 'Invalid backup file.');
  }
  state = {
    ...JSON.parse(state.lastBackupSnapshot),
    lastBackupSnapshot: state.lastBackupSnapshot,
  };
  return ok({
    restored: true,
    safetyBackupUri: 'fake://safety_backup.db',
    counts: getTableCounts(),
  });
}
