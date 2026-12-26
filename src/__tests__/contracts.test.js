import fs from 'node:fs';
import path from 'node:path';

import { ATTENDANCE_STATUS, CONTRACT_METHODS, ERROR_CODES, SESSION_STATUS } from '../contracts';
import * as fakes from '../fakes';
import * as services from '../services';

describe('contracts, fakes, and real services wiring', () => {
  beforeEach(() => {
    fakes.resetFakeState();
  });

  it('should expose every CONTRACT_METHODS entry on fakes.js and real services.js', () => {
    for (const methodName of CONTRACT_METHODS) {
      expect(typeof fakes[methodName]).toBe('function');
      expect(typeof services[methodName]).toBe('function');
    }
  });

  it('should have ZERO imports from fakes.js in production services.js (M7 check)', () => {
    const servicesSource = fs.readFileSync(path.resolve('src/services.js'), 'utf8');
    expect(/from\s+['"]\.\/fakes['"]|require\(['"]\.\/fakes['"]\)/.test(servicesSource)).toBe(false);
  });

  it('should return DB_ERROR cleanly when services.js is called before database initialization', async () => {
    services.setActiveDatabase(null);
    const res = await services.listAcademicYears();
    expect(res.ok).toBe(false);
    expect(res.error.code).toBe(ERROR_CODES.DB_ERROR);
  });

  it('should run a basic start -> mark -> double-tap -> undo -> review -> submit flow on fakes', async () => {
    const start = await fakes.startSession({ classId: 1, subjectId: 1, sessionDate: '2026-12-26' });
    expect(start.ok).toBe(true);
    expect(start.data.counts).toEqual({ present: 0, absent: 0, unmarked: 10, total: 10 });
    expect(start.data.currentRecord.rollNoSnapshot).toBe('001');

    const sessionId = start.data.session.id;
    const firstRecordId = start.data.currentRecord.id;

    const mark1 = await fakes.markStudent({
      sessionId,
      recordId: firstRecordId,
      status: ATTENDANCE_STATUS.PRESENT,
      expectedPosition: 0,
      requestId: 'tap-1',
    });
    expect(mark1.ok).toBe(true);
    expect(mark1.data.session.currentPosition).toBe(1);

    const dupTap = await fakes.markStudent({
      sessionId,
      recordId: firstRecordId,
      status: ATTENDANCE_STATUS.ABSENT,
      expectedPosition: 0,
      requestId: 'tap-2',
    });
    expect(dupTap.ok).toBe(false);
    expect(dupTap.error.code).toBe(ERROR_CODES.DOUBLE_TAP_REJECTED);

    const undo = await fakes.undoLastAction({ sessionId });
    expect(undo.ok).toBe(true);
    expect(undo.data.currentRecord.rollNoSnapshot).toBe('001');
    expect(undo.data.currentRecord.status).toBeNull();

    const logs = await fakes.getChangeLog({ sessionId });
    expect(logs.ok).toBe(true);
    expect(logs.data).toHaveLength(1);
    expect(logs.data[0].previousStatus).toBe('P');
    expect(logs.data[0].newStatus).toBeNull();

    await fakes.goToReview({ sessionId });
    const blockedSubmit = await fakes.submitSession({ sessionId, allowUnmarked: false });
    expect(blockedSubmit.ok).toBe(false);
    expect(blockedSubmit.error.code).toBe(ERROR_CODES.UNMARKED_CONFIRMATION_REQUIRED);

    const okSubmit = await fakes.submitSession({ sessionId, allowUnmarked: true });
    expect(okSubmit.ok).toBe(true);
    expect(okSubmit.data.session.status).toBe(SESSION_STATUS.COMPLETED);
    expect(okSubmit.data.counts.unmarked).toBe(10);

    const pcts = await fakes.getStudentPercentages({ classId: 1, subjectId: 1 });
    expect(pcts.ok).toBe(true);
    expect(pcts.data[0].percentage).toBeNull();
  });
});
