# `src/excel/` — Owner: Member B (Excel)

Put here (starting M2):
- `smokeTest.js` (M2) — Android/Hermes ExcelJS risk check (`writeBuffer()` + `File` read-back).
- `workbookData.js` (M3) — pure matrix, summary, session log, change log, sheet sanitizer, formula-injection guard.
- `writeWorkbook.js` (M5) — ExcelJS workbook builder with cached formula results, colours, freeze panes, print setup.
- `exportService.js` (M5) — atomic temp-verify-replace export & `expo-sharing`.
- `__tests__/` — pure builder & workbook round-trip tests.
