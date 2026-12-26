import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { ATTENDANCE_STATUS, SESSION_STATUS } from '../../contracts';
import { runMigrations } from '../../database/migrations';
import { listStudents, upsertRoster } from '../../database/roster';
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
  goToReview,
  markStudent,
  resumeSession,
  startSession,
  submitSession,
  undoLastAction,
} from '../engine';
import {
  findUnfinishedSessions,
  getChangeLog,
  getStudentPercentages,
  listSessionHistory,
} from '../history';

function makeTempDbPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'attendance-m4-'));
  return { dir, dbPath: path.join(dir, 'test.db') };
}

describe('Member A M4 recovery, history, and percentages', () => {
  it('should resume at student 65 after closing and reopening a file-backed DB and keep Undo working', async () => {
    const { dir, dbPath } = makeTempDbPath();
    let db = openTestDatabase(dbPath);
    try {
      await runMigrations(db);
      const year = (await createAcademicYear(db, { name: '2026-27' })).data;
      const sem = (await createSemester(db, { academicYearId: year.id, name: 'Sem 3' })).data;
      const cls = (await createClass(db, { semesterId: sem.id, name: 'CSE-3A' })).data;
      const subj = (await createSubject(db, { classId: cls.id, name: 'DBMS' })).data;

      const roster = Array.from({ length: 100 }, (_, i) => {
        const rollNo = String(i + 1).padStart(3, '0');
        return { rollNo, usn: `1RV24CS${rollNo}`, name: `Student ${rollNo}` };
      });
      await upsertRoster(db, { classId: cls.id, students: roster });

      const start = await startSession(db, { classId: cls.id, subjectId: subj.id });
      const sessionId = start.data.session.id;
      let current = start.data.currentRecord;

      for (let i = 0; i < 65; i += 1) {
        const res = await markStudent(db, {
          sessionId,
          recordId: current.id,
          status: i === 64 ? ATTENDANCE_STATUS.ABSENT : ATTENDANCE_STATUS.PRESENT,
          expectedPosition: i,
        });
        current = res.data.currentRecord;
      }

      // Simulate app kill / phone reboot by closing the file-backed DB.
      await db.closeAsync();

      // Reopen fresh connection and re-run idempotent migrations.
      db = openTestDatabase(dbPath);
      await runMigrations(db);

      const unfinished = await findUnfinishedSessions(db);
      expect(unfinished.ok).toBe(true);
      expect(unfinished.data).toHaveLength(1);
      expect(unfinished.data[0].session.currentPosition).toBe(65);
      expect(unfinished.data[0].counts).toEqual({
        present: 64,
        absent: 1,
        unmarked: 35,
        total: 100,
      });

      const resumed = await resumeSession(db, { sessionId });
      expect(resumed.ok).toBe(true);
      expect(resumed.data.currentRecord.rollNoSnapshot).toBe('066');
      expect(resumed.data.canUndo).toBe(true);

      // Undo AFTER restart must restore student 065.
      const undone = await undoLastAction(db, { sessionId });
      expect(undone.ok).toBe(true);
      expect(undone.data.currentRecord.rollNoSnapshot).toBe('065');
      expect(undone.data.currentRecord.status).toBeNull();
      expect(undone.data.session.currentPosition).toBe(64);
    } finally {
      await db.closeAsync();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('should calculate percentages from COMPLETED sessions only, keep NULL out, and include inactive students with history', async () => {
    const db = openTestDatabase(':memory:');
    try {
      await runMigrations(db);
      const year = (await createAcademicYear(db, { name: '2026-27' })).data;
      const sem = (await createSemester(db, { academicYearId: year.id, name: 'Sem 3' })).data;
      const cls = (await createClass(db, { semesterId: sem.id, name: 'CSE-3A' })).data;
      const subj = (await createSubject(db, { classId: cls.id, name: 'Algorithms' })).data;

      await upsertRoster(db, {
        classId: cls.id,
        students: [
          { rollNo: '001', usn: '1RV24CS001', name: 'Alice' },
          { rollNo: '002', usn: '1RV24CS002', name: 'Bob' },
          { rollNo: '003', usn: '1RV24CS003', name: 'Charlie' },
        ],
      });

      // Session 1: COMPLETED — Alice P, Bob A, Charlie NULL.
      const s1 = await startSession(db, { classId: cls.id, subjectId: subj.id, sessionDate: '2026-12-20' });
      let cur = s1.data.currentRecord;
      cur = (await markStudent(db, { sessionId: s1.data.session.id, recordId: cur.id, status: 'P', expectedPosition: 0 })).data.currentRecord;
      await markStudent(db, { sessionId: s1.data.session.id, recordId: cur.id, status: 'A', expectedPosition: 1 });
      await goToReview(db, { sessionId: s1.data.session.id });
      await submitSession(db, { sessionId: s1.data.session.id, allowUnmarked: true });

      // Session 2: CANCELLED — must NOT affect percentages.
      const s2 = await startSession(db, { classId: cls.id, subjectId: subj.id, sessionDate: '2026-12-21' });
      await markStudent(db, { sessionId: s2.data.session.id, recordId: s2.data.currentRecord.id, status: 'A', expectedPosition: 0 });
      await cancelSession(db, { sessionId: s2.data.session.id, reason: 'Cancelled' });

      // Deactivate Bob (has history) and keep Charlie (never marked, percentage null).
      await upsertRoster(db, {
        classId: cls.id,
        mode: 'replace',
        students: [
          { rollNo: '001', usn: '1RV24CS001', name: 'Alice' },
          { rollNo: '003', usn: '1RV24CS003', name: 'Charlie' },
        ],
      });

      // Correct Alice's completed record P -> A with reason.
      const aliceRec = (await db.getFirstAsync(
        'SELECT id FROM attendance_records WHERE session_id = ? AND roll_no_snapshot = ?;',
        s1.data.session.id,
        '001'
      ));
      await correctRecord(db, {
        sessionId: s1.data.session.id,
        recordId: aliceRec.id,
        newStatus: 'A',
        reason: 'Correction test',
      });

      const pcts = await getStudentPercentages(db, { classId: cls.id, subjectId: subj.id });
      expect(pcts.ok).toBe(true);
      expect(pcts.data).toHaveLength(3);

      const alice = pcts.data.find((r) => r.rollNo === '001');
      const bob = pcts.data.find((r) => r.rollNo === '002');
      const charlie = pcts.data.find((r) => r.rollNo === '003');

      expect(alice.percentage).toBe(0);
      expect(bob.isActive).toBe(0);
      expect(bob.percentage).toBe(0);
      expect(charlie.percentage).toBeNull();

      const histAll = await listSessionHistory(db, { classId: cls.id, includeCancelled: true });
      expect(histAll.data).toHaveLength(2);

      const histCompleted = await listSessionHistory(db, { classId: cls.id, includeCancelled: false });
      expect(histCompleted.data).toHaveLength(1);
      expect(histCompleted.data[0].status).toBe(SESSION_STATUS.COMPLETED);

      const changeLog = await getChangeLog(db, { classId: cls.id });
      expect(changeLog.ok).toBe(true);
      expect(changeLog.data).toHaveLength(1);
      expect(changeLog.data[0].previousStatus).toBe('P');
      expect(changeLog.data[0].newStatus).toBe('A');
      expect(changeLog.data[0].reason).toBe('Correction test');
    } finally {
      await db.closeAsync();
    }
  });
});
