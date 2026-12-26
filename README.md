# Attendance App (Offline Android · Expo SDK 58 · JavaScript)

Read [AGENTS.md](./AGENTS.md) and [docs/SPEC.md](./docs/SPEC.md) first.
Step-by-step team prompts live in [Attendance App Detailed Prompt Kit.md](./Attendance%20App%20Detailed%20Prompt%20Kit.md).

## First-Time Setup (All 3 Members)

1. Verify Node.js LTS (`>= 22.13`): `node -v`
2. Align and install exact Expo SDK 58 packages:
   ```bash
   npx expo install expo-dev-client expo-sqlite expo-file-system expo-document-picker expo-sharing @react-navigation/native @react-navigation/native-stack react-native-screens react-native-safe-area-context
   npm install
   npx expo install --fix
   npx expo-doctor
   ```
3. Run tests: `npm test`
4. Run on your USB-connected Android phone: `npx expo run:android`

## Who Starts Where (Milestone M2)

| Member | Owned Folders | First Prompt in Kit |
| --- | --- | --- |
| **A: Data** | `src/database/`, `src/attendance/`, `src/backup/` | Section 9.1 |
| **B: Excel** | `src/students/`, `src/excel/`, `scripts/` | Section 9.2 (ExcelJS risk check first) |
| **C: Screens** | `src/screens/`, `src/components/`, `src/navigation/`, `App.js`, `app.json`, `eas.json` | Section 9.4 |

> **Important:** Do NOT edit `src/contracts.js` without explicit agreement from A, B, and C.
> Before publishing an APK in M7, change `android.package` in `app.json` to your team's unique ID and always build updates with the same Expo account and keystore.
