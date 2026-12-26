# Attendance App: Antigravity Prompt Kit

For a team of 3 · Expo (Android) · JavaScript · 26 December 2026

## Read this first

**Language:** Expo apps run JavaScript, not Java. This kit uses JavaScript in place of the TypeScript in your spec. Do not let the agent write Java.

**How to use this kit**

1. Do the milestones in order, M0 to M7.
2. Copy one prompt at a time into Antigravity, in **Planning mode**. Read its plan, then approve.
3. Run the tests under that milestone. Move on only when **all three members** pass.
4. If something fails, use the fix prompts at the end. Do not type “fix it”.

**Who owns what** (never ask your agent to edit another member’s folders)

| Member | Job | Folders |
| --- | --- | --- |
| A: Data | Database, attendance logic, backup | src/database, src/attendance, src/backup |
| B: Excel | Student import, workbook export | src/students, src/excel, scripts |
| C: Screens | All screens, integration, APK | src/screens, src/components, App.js |

## M0: Setup (everyone)

Install on all three laptops: Antigravity, Node.js (current LTS, at least 22.13), Git, Android Studio. Make a GitHub account. On each Android phone, turn on Developer options and USB debugging.

**Member C only** creates the project and pushes it to a private GitHub repo:

```bash
npx create-expo-app@latest attendance --template blank
cd attendance
npx expo install expo-dev-client expo-sqlite expo-file-system expo-document-picker expo-sharing
npm install exceljs buffer
npx expo run:android
```

If it asks for an SDK version, choose 58 (SDK 59 is still beta). Invite A and B, who clone the repo, run `npm install`, then `npx expo run:android`.

Then add two files to the repo root: `docs/SPEC.md` (paste your full specification; delete the diagram styling junk and image links) and `AGENTS.md` (below). Antigravity reads AGENTS.md automatically.

### AGENTS.md (copy exactly)

```markdown
# Project rules
Offline Android attendance app. Expo, JavaScript only (.js/.jsx). No TypeScript, no Java.
Read docs/SPEC.md. Where this file and SPEC.md disagree, THIS FILE WINS.

## Working rules
- The user cannot read code well. Explain plans and results in simple English.
- Plan first. Edit only the folders owned by the member named in the prompt.
- Never change src/contracts.js without the user saying the whole team agreed.
- Never claim something works without running it. Show the test output.
- Never delete or weaken a test to make it pass.
- No servers, no login, no analytics, no network calls.
- Install Expo packages with `npx expo install`. Ask before adding any other package.
- Check the docs for the installed Expo SDK before using an Expo API. Do not use expo-file-system/legacy.

## Database rules
- Turn on foreign keys and WAL. Use schema versioning with PRAGMA user_version.
- Use withExclusiveTransactionAsync and run every query in it on the txn object, not on db.
- roll_no is TEXT (keeps 001). Students also have sort_order INTEGER.
- Session status: IN_PROGRESS, PAUSED, REVIEW, COMPLETED, CANCELLED. No row means not started.
- Store current_position (place in the ordered roster), never assume roll numbers are consecutive.
- Starting a session creates one record per active student, status NULL, with roll, USN and name snapshots.
- Only one unfinished session per class and subject.
- Undo history is saved in an attendance_actions table so it survives app restarts.
- attendance_events is append-only and logs only changes to an already marked status, including undo.
- subject names are unique within a class.
- Never delete students with history; set is_active = 0.
- session_date is the phone's local date, not the UTC date.

## Attendance rules
- NULL is never treated as Absent.
- Percent = P / (P + A), completed sessions only. Show blank if P + A = 0.
- A button press acts once, even if tapped twice quickly.
- Submitting with unmarked students needs an explicit confirmation.

## Excel and backup rules
- Use ExcelJS for reading and writing .xlsx.
- Two sessions of one subject on one date get separate columns.
- Sheet names: max 31 characters, no \ / ? * [ ] :, no duplicates.
- Never copy the .db file for backup (WAL can hold unsaved data). Use the expo-sqlite serialize or backup API.
```

**M0 test:** all three phones show the starter app. `git pull` works on all three laptops.

## Git routine (everyone, every milestone)

Paste this before starting:

```text
Switch to main, pull the latest code, run npm install, and create a branch named <member>-m<number>. Tell me if anything conflicts.
```

Paste this after your tests pass:

```text
Run all tests. If they pass, commit my changes with a clear message, push the branch and give me the link to open a pull request. Do not merge it. List every file changed.
```

Merge order each milestone: A, then B, then C. After merging, each member pulls main and reruns the tests.

## M1: Skeleton and contracts

This lets all three work at the same time. **Do it together on C’s laptop**, then merge before anyone else starts.

```text
Read AGENTS.md and docs/SPEC.md. We are Member C doing the shared skeleton, so you may create all folders.
1. Create the folder structure from the spec using .js files.
2. Create src/contracts.js: documented function signatures and example return objects for everything the screens need: create/list academic year, semester, class, subject; preview and confirm student import; start, resume, pause, mark, undo, correct, submit, cancel a session; history and percentages; export workbook; backup and restore.
3. Create src/fakes.js implementing every contract with 10 fake students held in memory.
4. Create src/services.js, the only file screens import services from. It exports the fakes for now.
5. Add navigation with empty screens: Home, Setup (year, semester, class, subject), Import, RollCall, Review, History, Export.
6. Set up Jest with jest-expo, add npm test, and add one test that checks fakes.js provides every contract.
Explain contracts.js to us in plain English.
```

**Tests:** `npm test` passes. Every screen opens on the phone. All three read the plain-English contract list and agree on it.

## M2: Database and student import

### Member A

```text
Read AGENTS.md, docs/SPEC.md, src/contracts.js. I am Member A.
Build the database: schema from the spec with the AGENTS.md changes, migrations, and the setup and roster functions from the contracts. Database functions must receive the db object as an argument, so Jest can run them on Node's built-in node:sqlite through a small test adapter.
Write tests for: migration on an empty database, running it twice, duplicate roll number, duplicate USN, roll 001 stays text, foreign keys enforced, roster update that keeps old students' history.
```

### Member B

```text
Read AGENTS.md, docs/SPEC.md, src/contracts.js. I am Member B.
First, a risk check: write a tiny temporary test in my folders that creates and reads an .xlsx with ExcelJS inside the Android app, including a frozen row and a coloured cell. Ask Member C to add a temporary button if one is needed. If ExcelJS fails on the phone, stop and explain; do not switch libraries without asking.
Then build student import: pick a file, read it, detect columns (with manual mapping if unsure), validate, return a preview with row-numbered errors. Nothing is saved until confirm, which calls Member A's contract functions.
In scripts/, generate test files: 100 students, 500 students, and a bad file with duplicate roll, duplicate USN, empty name, missing roll, and a gap in roll numbers.
Write Jest tests for all of these.
```

### Member C

```text
Read AGENTS.md, docs/SPEC.md, src/contracts.js. I am Member C.
Using only src/services.js, build the Home, Setup and Import screens. Import shows a preview, valid count, errors by row, and Confirm. If a roster exists, ask explicitly before updating it. Include loading, empty and error states.
Write component tests for the error list and Confirm button states.
```

**Integration prompt (C, after A and B merge):**

```text
In src/services.js, replace the fake setup and import functions with the real ones. Keep fakes for the rest. Run all tests and tell me exactly what to tap to verify it on the phone.
```

**Phone tests**

| Do this | Expected |
| --- | --- |
| Import the 100 file | 100 students in roll order |
| Import the 500 file (new class) | 500, no freeze or crash |
| Import the bad file | Each problem listed with its row; nothing saved |
| Close and reopen the app | Students still there |

## M3: Roll call

### Member A

```text
I am Member A. Read AGENTS.md. Build the attendance engine as a state machine: start, mark present, mark absent, pause, resume, undo, correct, submit, cancel. Each mark saves the status and the next position in one exclusive transaction. Reject marks on closed sessions, students outside the session, and repeat taps.
Write tests for every state change, including: mark 100 students, undo several times, correct a completed session (event is logged), double call marks once, non-consecutive rolls, a failure halfway through leaves nothing half-saved.
```

### Member B

```text
I am Member B. Read AGENTS.md. Build pure functions that turn database rows into workbook data: subject matrix, per-subject summary, session log, change log. No file writing yet.
Test with fixed sample data: 27 present and 3 absent gives 90%; blank stays blank; cancelled and unfinished sessions are excluded; two sessions on one day give two columns; no sessions gives no divide-by-zero.
```

### Member C

```text
I am Member C. Read AGENTS.md. Build the RollCall and Review screens using src/services.js. RollCall: large roll number, name, USN, progress (25 of 100), two very large well-separated Present and Absent buttons, Undo, Pause. Disable buttons while saving. Review: counts, unmarked list, absent list, tap to correct, Submit with confirmation.
Write component tests including a fast double tap.
```

**Integration prompt (C):** switch the attendance functions in services.js to real ones, same wording as M2.

**Phone tests**

| Do this | Expected |
| --- | --- |
| Mark all 100 | Review counts add up to 100 |
| Tap Absent twice very fast | Only one student marked |
| Mark Absent, then Undo | Same student shown, unmarked |
| Leave one unmarked and submit | Warning; it stays blank, not Absent |

## M4: Recovery and history

**A:**

```text
I am Member A. Add functions to find unfinished sessions and to return session history and per-subject percentages. Test: close the database at student 65, reopen, resume at 65, and Undo still works.
```

**B:**

```text
I am Member B. Review import for difficult files: extra blank rows, spaces around values, numbers stored as text, different header names, a non-xlsx file, a password-protected file. Each must give a clear message, never a crash. Add a test per case.
```

**C:**

```text
I am Member C. On app start, offer to resume an unfinished session. Build the History screen with session list, percentages and correction with a reason. Make the Android back button safe during roll call. Connect the new functions in services.js.
```

**Phone tests:** swipe the app away at student 65 and reopen (resumes at 65). Restart the phone mid-session (same). Correct an old record (history shows old status, new status, reason).

## M5: Excel export

**A:**

```text
I am Member A. Provide one function returning everything needed for a class and semester export from a consistent read. Include students who are now inactive but have history. Test it.
```

**B:**

```text
I am Member B. Build the workbook from SPEC.md section 3: README, Student Master, one sheet per subject, Summary, Session Log, Change Log. Frozen headers and roll/name columns, filters, widths, percentage formulas with cached results, P/A colours and legend, landscape printing. Keep roll numbers and USNs as text. Treat names beginning with = as plain text. Write to a temporary file, verify it can be reopened, then replace the old file. Then share it.
Test by reading the generated workbook back and checking sheet names and cell values, including long and similar subject names.
```

**C:**

```text
I am Member C. Build the Export screen: choose class and semester, show progress, success, error and Share. A failed export must say attendance is still saved. Connect the real export in services.js.
```

**Phone tests:** export, then open in **Microsoft Excel or LibreOffice on a laptop**. No repair warning; P/A values match the app; percentages correct for 3 students you calculate by hand; 001 still shows as 001; unmarked cells are empty.

## M6: Backup and restore

**A:**

```text
I am Member A. Build backup and restore using the expo-sqlite serialize or backup API. Restore must validate the file and schema version first, make a safety copy of current data, and roll back on failure. Test: restored counts and records equal the original; a corrupt file changes nothing.
```

**B:**

```text
I am Member B. Write an end-to-end test in scripts or my folders: import 500 students, run 60 sessions across 3 subjects, export, read back and compare every status with the database. Report time taken and file size.
```

**C:**

```text
I am Member C. Add Backup and Restore to the Export screen. Restore needs a second confirmation that explains current data will be replaced. Remind the user to save backups outside the phone.
```

**Phone tests:** back up, add a session, restore (the new session is gone, old data matches). Choose a random file (rejected, data unchanged). Low storage: fill a test phone nearly full, export (clear error, data safe).

## M7: Release (C builds, everyone tests)

```text
I am Member C. Remove fakes from services.js, delete temporary test buttons, set the app name, package name and icon. Configure EAS Build with a preview profile that produces an installable APK. Run npx expo-doctor and all tests, then give me the build command and steps.
```

Build the shared APK with EAS (free account, internet needed only while building). Always use the same Expo account and signing key, or an update will not install over the old app. **Uninstalling erases all data**, so back up first.

**Final test, on the release APK in airplane mode** (the development build needs your laptop, so it does not prove offline use)

| Member | Checks |
| --- | --- |
| A | Force-close during roll call, restart phone, install an update over old data, restore backup |
| B | All import files, export a full semester, open on laptop |
| C | One real 100-student roll call, large font setting, small screen, back button |

**Done means:** every table above passes, `npm test` passes, and a teacher who has never seen the app can take attendance without help.

## Fix prompts

**Something broke**

```text
I am Member <A/B/C>. What I did: <steps>. What I expected: <result>. What happened: <result and full red error text>. Find the root cause and explain it simply. Write a failing test first, then fix it. Stay in my folders.
```

**The bug is in someone else’s folder**

```text
Do not edit it. Write a short bug report for Member <X> with steps, expected, actual and the likely file.
```

**The agent keeps looping**

```text
Stop. Do not edit anything. List what you tried, what you know for certain, and two other possible causes. Propose the smallest check for each.
```

**Check another member’s pull request**

```text
Review this branch against AGENTS.md and the current milestone. Do not change code. List problems that could lose or falsify attendance first, then anything edited outside the owner's folders, then missing tests.
```
