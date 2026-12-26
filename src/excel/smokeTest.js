/**
 * ExcelJS compatibility & Hermes risk check (Member B - M2).
 * Verifies creating, writing via writeBuffer(), saving/reloading bytes,
 * frozen header row, fill colour, and TEXT roll number "001".
 */
import ExcelJS from 'exceljs';

import { ERROR_CODES, err, ok } from '../contracts';

function resolveFileIo(io) {
  if (io) return io;
  // Lazy require so Node/Jest tests do not import native Expo modules.
  const { createExpoFileIo } = require('./expoFileIo');
  return createExpoFileIo();
}

function toUint8Array(bufferLike) {
  if (bufferLike instanceof Uint8Array) {
    return bufferLike;
  }
  if (bufferLike instanceof ArrayBuffer) {
    return new Uint8Array(bufferLike);
  }
  if (ArrayBuffer.isView(bufferLike)) {
    return new Uint8Array(bufferLike.buffer, bufferLike.byteOffset, bufferLike.byteLength);
  }
  return new Uint8Array(bufferLike);
}

/**
 * Pure in-memory ExcelJS round-trip check (works in Node, Jest, and Hermes).
 */
export async function runExcelBufferSmokeTest() {
  try {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Attendance App';
    const sheet = workbook.addWorksheet('SmokeTest', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    sheet.addRow(['Roll No', 'Name', 'Status']);
    const dataRow = sheet.addRow(['001', 'Test Student', 'P']);

    const rollCell = dataRow.getCell(1);
    rollCell.numFmt = '@';

    const statusCell = dataRow.getCell(3);
    statusCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFD9EAD3' },
    };

    const rawBuffer = await workbook.xlsx.writeBuffer();
    const bytes = toUint8Array(rawBuffer);

    const reloaded = new ExcelJS.Workbook();
    await reloaded.xlsx.load(bytes);

    const rSheet = reloaded.getWorksheet('SmokeTest');
    if (!rSheet) {
      return err(ERROR_CODES.EXPORT_FAILED, 'SmokeTest sheet missing after reload.');
    }

    const rRoll = rSheet.getCell('A2').value;
    const rStatusCell = rSheet.getCell('C2');
    const fgColor = rStatusCell.fill?.fgColor?.argb || '';
    const frozenY = rSheet.views?.[0]?.ySplit ?? 0;

    const checks = {
      rollIsExactString001: rRoll === '001' && typeof rRoll === 'string',
      colourPreserved: fgColor.toUpperCase().endsWith('D9EAD3'),
      frozenHeaderPreserved: frozenY === 1,
    };

    if (!checks.rollIsExactString001 || !checks.colourPreserved || !checks.frozenHeaderPreserved) {
      return err(ERROR_CODES.EXPORT_FAILED, 'ExcelJS round-trip check failed.', { checks, fgColor, frozenY, rRoll });
    }

    return ok({
      byteSize: bytes.byteLength,
      checks,
      bytes,
    });
  } catch (error) {
    return err(ERROR_CODES.EXPORT_FAILED, 'ExcelJS buffer smoke test threw an error.', {
      cause: error.message,
    });
  }
}

/**
 * Full device smoke test including expo-file-system write + read-back + cleanup.
 */
export async function runExcelSmokeTest({ io = null } = {}) {
  const activeIo = resolveFileIo(io);
  const bufferResult = await runExcelBufferSmokeTest();
  if (!bufferResult.ok) {
    return bufferResult;
  }

  let tempUri = null;
  try {
    const temp = await activeIo.writeCacheTemp('exceljs_smoke_test.xlsx', bufferResult.data.bytes);
    tempUri = temp.uri;

    const readBack = await activeIo.readBytes(tempUri);
    if (!readBack.exists || readBack.size <= 0) {
      return err(ERROR_CODES.EXPORT_FAILED, 'Saved smoke-test Excel file could not be read back.');
    }

    const checkWorkbook = new ExcelJS.Workbook();
    await checkWorkbook.xlsx.load(readBack.bytes);
    const sheet = checkWorkbook.getWorksheet('SmokeTest');
    const rollValue = sheet?.getCell('A2').value;
    if (rollValue !== '001') {
      return err(ERROR_CODES.EXPORT_FAILED, 'Roll number changed after saving to disk.', { rollValue });
    }

    return ok({
      uri: tempUri,
      byteSize: readBack.size,
      checks: {
        ...bufferResult.data.checks,
        diskRoundTrip: true,
      },
    });
  } catch (error) {
    return err(ERROR_CODES.EXPORT_FAILED, 'ExcelJS disk smoke test failed.', {
      cause: error.message,
    });
  } finally {
    if (tempUri) {
      try {
        await activeIo.deleteFile(tempUri);
      } catch (_cleanupError) {
        // Ignore cleanup failure for smoke test temp file.
      }
    }
  }
}
