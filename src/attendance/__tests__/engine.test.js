import { ATTENDANCE_STATUS, ERROR_CODES, EVENT_SOURCE, SESSION_STATUS } from '../../contracts';
import { runMigrations } from '../../database/migrations';
import { upsertRoster } from '../../database/roster';
import {
  createAcademicYear,
  createClass,
  createSemester,
  createSubject,
} from '../../database/setup';
import { openTestDatabase } from '../../database/testAdapter';
import {
  cancelSession,
  correctRecord,
  getSessionState,
  goToReview,
  markStudent,
  pauseSession,
  resumeSession,
  startSession,
  submitSession,
  undoLastAction,
} from '../engine';

async function seedRoster(db, count = 5, rolls = null) {
  const year = (await createAcademicYear(db, { name: '2026-27' })).data;
  const sem = (await createSemester(db, { academicYearId: year.id, name: 'Sem 3' })).data;
  const cls = (await createClass(db, { semesterId: sem.id, name: 'CSE-3A' })).data;
  const subj = (await createSubject(db, { classId: cls.id, name: 'Data Structures' })).data;

  const list = [];
  const total = rolls ? rolls.length : count;
  for (let i = 0; i < total; i += 1) {
    const rollNo = rolls ? rolls[i] : String(i + 1).padStart(3, '0');
    list.push({
      rollNo,
      usn: `1RV24CS${String(i + 1).padStart(3, '0')}`,
      name: `Student ${rollNo}`,
    });
  }
  await upsertRoster(db, { classId: cls.id, students: list });
  return { year, sem, cls, subj };
}

describe('Member A M3 attendance engine', () => {
  let db;

  beforeEach(async () => {
    db = openTestDatabase(':memory:');
    await runMigrations(db);
  });

  afterEach(async () => {
    await db.closeAsync();
  });

  it('should mark 100 students sequentially and auto-transition to REVIEW', async () => {
    const { cls, subj } = await seedRoster(db, 100);
    const start = await startSession(db, { classId: cls.id, subjectId: subj.id });
    expect(start.ok).toBe(true);
    expect(start.data.counts).toEqual({ present: 0, absent: 0, unmarked: 100, total: 100 });

    let session = start.data.session;
    let current = start.data.currentRecord;

    for (let i = 0; i < 100; i += 1) {
      const status = i % 10 === 0 ? ATTENDANCE_STATUS.ABSENT : ATTENDANCE_STATUS.PRESENT;
      const res = await markStudent(db, {
        sessionId: session.id,
        recordId: current.id,
        status,
        expectedPosition: i,
        requestId: `req-${i}`,
      });
      expect(res.ok).toBe(true);
      session = res.data.session;
      current = res.data.currentRecord;
    }

    expect(session.status).toBe(SESSION_STATUS.REVIEW);
    expect(session.currentPosition).toBe(100);
    expect(current).toBeNull();

    // Initial NULL -> P/A must NOT create any attendance_events rows.
    const eventCount = await db.getFirstAsync('SELECT COUNT(*) AS cnt FROM attendance_events;');
    expect(eventCount.cnt).toBe(0);

    const submit = await submitSession(db, { sessionId: session.id });
    expect(submit.ok).toBe(true);
    expect(submit.data.session.status).toBe(SESSION_STATUS.COMPLETED);
    expect(submit.data.counts).toEqual({ present: 90, absent: 10, unmarked: 0, total: 100 });
  });

  it('should mark once on a double call with same expectedPosition or requestId', async () => {
    const { cls, subj } = await seedRoster(db, 3);
    const start = await startSession(db, { classId: cls.id, subjectId: subj.id });
    const sessionId = start.data.session.id;
    const recId = start.data.currentRecord.id;

    const first = await markStudent(db, {
      sessionId,
      recordId: recId,
      status: ATTENDANCE_STATUS.ABSENT,
      expectedPosition: 0,
      requestId: 'tap-1',
    });
    expect(first.ok).toBe(true);

    const secondSamePos = await markStudent(db, {
      sessionId,
      recordId: recId,
      status: ATTENDANCE_STATUS.ABSENT,
      expectedPosition: 0,
      requestId: 'tap-2',
    });
    expect(secondSamePos.ok).toBe(false);
    expect(secondSamePos.error.code).toBe(ERROR_CODES.DOUBLE_TAP_REJECTED);

    const secondSameReq = await markStudent(db, {
      sessionId,
      recordId: recId,
      status: ATTENDANCE_STATUS.PRESENT,
      expectedPosition: 1,
      requestId: 'tap-1',
    });
    expect(secondSameReq.ok).toBe(false);
    expect(secondSameReq.error.code).toBe(ERROR_CODES.DOUBLE_TAP_REJECTED);

    const state = await getSessionState(db, { sessionId });
    expect(state.data.counts).toEqual({ present: 0, absent: 1, unmarked: 2, total: 3 });
    expect(state.data.session.currentPosition).toBe(1);
  });

  it('should advance smoothly across non-consecutive roll numbers', async () => {
    const { cls, subj } = await seedRoster(db, 0, ['001', '005', '012', '104']);
    const start = await startSession(db, { classId: cls.id, subjectId: subj.id });
    expect(start.data.currentRecord.rollNoSnapshot).toBe('001');

    const step1 = await markStudent(db, {
      sessionId: start.data.session.id,
      recordId: start.data.currentRecord.id,
      status: ATTENDANCE_STATUS.PRESENT,
      expectedPosition: 0,
    });
    expect(step1.data.currentRecord.rollNoSnapshot).toBe('005');

    const step2 = await markStudent(db, {
      sessionId: start.data.session.id,
      recordId: step1.data.currentRecord.id,
      status: ATTENDANCE_STATUS.ABSENT,
      expectedPosition: 1,
    });
    expect(step2.data.currentRecord.rollNoSnapshot).toBe('012');
  });

  it('should undo multiple times including from REVIEW back to IN_PROGRESS and log events', async () => {
    const { cls, subj } = await seedRoster(db, 3);
    const start = await startSession(db, { classId: cls.id, subjectId: subj.id });
    const sessionId = start.data.session.id;

    let current = start.data.currentRecord;
    for (let i = 0; i < 3; i += 1) {
      const res = await markStudent(db, {
        sessionId,
        recordId: current.id,
        status: i === 2 ? ATTENDANCE_STATUS.ABSENT : ATTENDANCE_STATUS.PRESENT,
        expectedPosition: i,
      });
      current = res.data.currentRecord;
    }

    const undo1 = await undoLastAction(db, { sessionId });
    expect(undo1.ok).toBe(true);
    expect(undo1.data.session.status).toBe(SESSION_STATUS.IN_PROGRESS);
    expect(undo1.data.session.currentPosition).toBe(2);
    expect(undo1.data.currentRecord.rollNoSnapshot).toBe('003');
    expect(undo1.data.currentRecord.status).toBeNull();

    const undo2 = await undoLastAction(db, { sessionId });
    expect(undo2.ok).toBe(true);
    expect(undo2.data.session.currentPosition).toBe(1);
    expect(undo2.data.currentRecord.rollNoSnapshot).toBe('002');

    const undo3 = await undoLastAction(db, { sessionId });
    expect(undo3.ok).toBe(true);
    expect(undo3.data.session.currentPosition).toBe(0);
    expect(undo3.data.canUndo).toBe(false);

    const extraUndo = await undoLastAction(db, { sessionId });
    expect(extraUndo.ok).toBe(false);
    expect(extraUndo.error.code).toBe(ERROR_CODES.INVALID_STATE);

    const events = await db.getAllAsync('SELECT * FROM attendance_events ORDER BY id ASC;');
    expect(events).toHaveLength(3);
    expect(events[0].previous_status).toBe('A');
    expect(events[0].new_status).toBeNull();
    expect(events[0].source).toBe(EVENT_SOURCE.UNDO);
  });

  it('should enforce pause, resume, review, cancel, and closed-session mark guards', async () => {
    const { cls, subj } = await seedRoster(db, 2);
    const start = await startSession(db, { classId: cls.id, subjectId: subj.id });
    const sessionId = start.data.session.id;
    const firstRecordId = start.data.currentRecord.id;

    // Starting a second session while first is unfinished fails.
    const dupStart = await startSession(db, { classId: cls.id, subjectId: subj.id });
    expect(dupStart.ok).toBe(false);
    expect(dupStart.error.code).toBe(ERROR_CODES.UNFINISHED_SESSION_EXISTS);

    // Pause blocks marking.
    expect((await pauseSession(db, { sessionId })).ok).toBe(true);
    const markWhilePaused = await markStudent(db, {
      sessionId,
      recordId: firstRecordId,
      status: 'P',
      expectedPosition: 0,
    });
    expect(markWhilePaused.ok).toBe(false);
    expect(markWhilePaused.error.code).toBe(ERROR_CODES.INVALID_STATE);

    // Resume allows marking again.
    expect((await resumeSession(db, { sessionId })).ok).toBe(true);

    // Record from another session rejected.
    const otherSubj = (await createSubject(db, { classId: cls.id, name: 'OS' })).data;
    const otherStart = await startSession(db, { classId: cls.id, subjectId: otherSubj.id });
    const foreignRec = await markStudent(db, {
      sessionId,
      recordId: otherStart.data.currentRecord.id,
      status: 'P',
      expectedPosition: 0,
    });
    expect(foreignRec.ok).toBe(false);
    expect(foreignRec.error.code).toBe(ERROR_CODES.NOT_FOUND);

    // Cancel frees the (class_id, subject_id) partial unique index.
    expect((await cancelSession(db, { sessionId, reason: 'Holiday' })).ok).toBe(true);
    const markCancelled = await markStudent(db, {
      sessionId,
      recordId: firstRecordId,
      status: 'P',
      expectedPosition: 0,
    });
    expect(markCancelled.ok).toBe(false);
    expect(markCancelled.error.code).toBe(ERROR_CODES.INVALID_STATE);

    const restart = await startSession(db, { classId: cls.id, subjectId: subj.id });
    expect(restart.ok).toBe(true);
    expect(restart.data.session.slotNumber).toBe(2);
  });

  it('should require reason for COMPLETED corrections and keep unmarked as NULL on submit', async () => {
    const { cls, subj } = await seedRoster(db, 3);
    const start = await startSession(db, { classId: cls.id, subjectId: subj.id });
    const sessionId = start.data.session.id;

    const m1 = await markStudent(db, {
      sessionId,
      recordId: start.data.currentRecord.id,
      status: ATTENDANCE_STATUS.PRESENT,
      expectedPosition: 0,
    });
    expect(m1.ok).toBe(true);

    await goToReview(db, { sessionId });

    // Submit blocked without allowUnmarked.
    const blocked = await submitSession(db, { sessionId, allowUnmarked: false });
    expect(blocked.ok).toBe(false);
    expect(blocked.error.code).toBe(ERROR_CODES.UNMARKED_CONFIRMATION_REQUIRED);
    expect(blocked.error.details.unmarkedCount).toBe(2);

    // Submit allowed keeps remaining 2 as NULL.
    const submitted = await submitSession(db, { sessionId, allowUnmarked: true });
    expect(submitted.ok).toBe(true);
    expect(submitted.data.counts).toEqual({ present: 1, absent: 0, unmarked: 2, total: 3 });

    // Correcting COMPLETED without reason fails.
    const recId = start.data.currentRecord.id;
    const noReason = await correctRecord(db, {
      sessionId,
      recordId: recId,
      newStatus: ATTENDANCE_STATUS.ABSENT,
      reason: '   ',
    });
    expect(noReason.ok).toBe(false);
    expect(noReason.error.code).toBe(ERROR_CODES.REASON_REQUIRED);

    // Correcting COMPLETED with reason succeeds and logs event.
    const withReason = await correctRecord(db, {
      sessionId,
      recordId: recId,
      newStatus: ATTENDANCE_STATUS.ABSENT,
      reason: 'Verified seating chart',
    });
    expect(withReason.ok).toBe(true);
    expect(withReason.data.event.previousStatus).toBe('P');
    expect(withReason.data.event.newStatus).toBe('A');
    expect(withReason.data.event.source).toBe(EVENT_SOURCE.HISTORY_CORRECT);
    expect(withReason.data.event.reason).toBe('Verified seating chart');
  });

  it('should leave nothing half-saved if markStudent fails mid-transaction', async () => {
    const { cls, subj } = await seedRoster(db, 3);
    const start = await startSession(db, { classId: cls.id, subjectId: subj.id });
    const sessionId = start.data.session.id;
    const recId = start.data.currentRecord.id;

    const failed = await markStudent(db, {
      sessionId,
      recordId: recId,
      status: ATTENDANCE_STATUS.ABSENT,
      expectedPosition: 0,
      _onBeforeCommit: async () => {
        throw new Error('Disk write error');
      },
    });
    expect(failed.ok).toBe(false);
    expect(failed.error.code).toBe(ERROR_CODES.DB_ERROR);

    const state = await getSessionState(db, { sessionId });
    expect(state.data.session.currentPosition).toBe(0);
    expect(state.data.records[0].status).toBeNull();
    expect(state.data.canUndo).toBe(false);
  });
});
