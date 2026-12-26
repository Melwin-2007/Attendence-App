# `src/attendance/` — Owner: Member A (Data)

Put here (starting M3):
- `engine.js` — state machine (`startSession`, `getSessionState`, `markStudent`, `undoLastAction`, `pauseSession`, `resumeSession`, `goToReview`, `correctRecord`, `submitSession`, `cancelSession`).
- `history.js` (M4) — `findUnfinishedSessions`, `listSessionHistory`, `getStudentPercentages`, `getChangeLog`.
- `__tests__/` — Jest tests covering state transitions, double-taps, undo across restarts, and rollbacks.
