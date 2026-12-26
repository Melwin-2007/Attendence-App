# `src/students/` — Owner: Member B (Excel)

Put here (starting M2):
- `filePicker.js` — `expo-document-picker` wrapper.
- `parseWorkbook.js` — reads `.xlsx` with ExcelJS + `expo-file-system` (`File`, `Paths`, no `/legacy`).
- `validateImport.js` — pure row-numbered validator (gaps warn, duplicates/missing error).
- `importService.js` — `previewStudentImport`, `confirmStudentImport`.
- `__tests__/` — valid, bad, and difficult-file tests (M2 & M4).
