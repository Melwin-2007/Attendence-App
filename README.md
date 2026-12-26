# Attendance App (Offline Android · Expo SDK 58 · JavaScript)

An offline-first classroom attendance app built with **Expo SDK 58**, **React Native**, **SQLite (`expo-sqlite`)**, **ExcelJS**, and **JavaScript only** (no Java, no TypeScript, no server, no login, no runtime network calls).

Read [AGENTS.md](./AGENTS.md) and [docs/SPEC.md](./docs/SPEC.md) for the project rules and architecture.

## How to Run

1. Verify Node.js LTS (`>= 22.13`):
   ```bash
   node -v
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
   > **Windows PowerShell note:** If `npm` is blocked by execution policy, use `npm.cmd` (for example `npm.cmd install` and `npm.cmd test`).
3. Run the automated test suite:
   ```bash
   npm test
   ```
4. Run on a USB-connected Android phone or emulator:
   ```bash
   npx expo run:android
   ```
5. Check project health:
   ```bash
   npx expo-doctor
   ```

## UI Theme & Accessibility

The light theme tokens live in `src/components/theme.js` and meet WCAG AA contrast:
- Primary: `#4F46E5` (indigo) / dark `#4338CA`
- Background: `#F8FAFC`, Cards: `#FFFFFF`, Text: `#0F172A`
- Present: `#15803D`, Absent: `#DC2626`, Warning: `#B45309`
- Every status displays a clear text label (`PRESENT`, `ABSENT`, `UNMARKED`, `COMPLETED`, etc.) instead of color alone.
- All screens use `ScreenContainer` so layouts stay full-width on phones and centered (`maxWidth: 840`) on tablets/desktops.
- Touch targets are at least 48x48dp, with large separated `PRESENT` and `ABSENT` buttons on Roll Call.

## What Each File / Folder Does

| Path | Purpose |
| --- | --- |
| `index.js` | Loads `Buffer` and `process` polyfills required by ExcelJS before booting `App.js`. |
| `App.js` | Root component that opens the local SQLite database and shows loading/retry UI before loading screens. |
| `src/contracts.js` | Shared list of all 33 async service methods and the `{ ok, data/error }` result shape. |
| `src/services.js` | Single bridge file screens import from (wired to real SQLite, backup, and Excel modules). |
| `src/services.web.js` | Browser-only preview adapter backed by in-memory sample data (`src/fakes.js`). |
| `src/navigation/AppNavigator.js` | Stack navigator linking all 7 screens. |
| `src/components/theme.js` | Shared color, spacing, border-radius, and responsive layout constants. |
| `src/components/ScreenContainer.js` | Responsive scrollable page wrapper centered on wider screens. |
| `src/components/PrimaryButton.js` | Accessible button (`>= 48dp`) with loading and disabled states. |
| `src/components/ChipSelector.js` | Reusable tap-to-select chip row for classes, subjects, filters, and modes. |
| `src/components/ConfirmModal.js` | Confirmation dialog for destructive or important actions. |
| `src/components/LoadingState.js` | Spinner and status message while async work runs. |
| `src/components/EmptyState.js` | Friendly message when no records exist yet. |
| `src/components/ErrorBanner.js` | High-contrast alert banner with optional Retry/Dismiss actions. |
| `src/screens/HomeScreen.js` | Unfinished session recovery banner, quick-start roll call, and navigation hub. |
| `src/screens/SetupScreen.js` | 4-step setup for Academic Year, Semester, Class, and Subjects. |
| `src/screens/ImportScreen.js` | Excel (`.xlsx`) student import with manual column mapping, row-error preview, and safe confirmation. |
| `src/screens/RollCallScreen.js` | Fast one-by-one roll call with double-tap lock, persistent Undo, Pause, Review, and Back-button guard. |
| `src/screens/ReviewScreen.js` | Summary counts, student filters, pre-submit corrections, and unmarked-student confirmation. |
| `src/screens/HistoryScreen.js` | Completed-only percentages (`—` when no marks), session list, reason-required corrections, and audit Change Log. |
| `src/screens/ExportScreen.js` | Atomic `.xlsx` export + Share, WAL-safe backup, validation, and double-confirmed restore. |
| `src/database/` | SQLite connection, schema migrations (`PRAGMA user_version`), setup CRUD, roster upsert, export queries, and Jest test adapter. |
| `src/attendance/` | Attendance session state machine (`engine.js`) and history/percentage queries (`history.js`). |
| `src/backup/` | WAL-safe SQLite backup creation, validation, and rollback-protected restore. |
| `src/students/` | `.xlsx` file picker, parser, row validator, and import orchestration. |
| `src/excel/` | Workbook data builder, ExcelJS writer (with formula-injection protection), and atomic export/share. |
| `src/utils/` | Local date helper (`localDate.js`) and natural roll-number sorting (`naturalSort.js`). |
| `scripts/` | Test `.xlsx` fixtures and end-to-end stress test (`e2e500x60.js`). |

## Team Folder Ownership (from AGENTS.md)

| Member | Owned Folders |
| --- | --- |
| **A: Data** | `src/database/`, `src/attendance/`, `src/backup/` |
| **B: Excel** | `src/students/`, `src/excel/`, `scripts/` |
| **C: Screens** | `src/screens/`, `src/components/`, `src/navigation/`, `App.js`, `app.json`, `eas.json` |

> **Important:** Do NOT edit `src/contracts.js` without explicit agreement from A, B, and C.
