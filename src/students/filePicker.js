/**
 * Document picker wrapper for selecting .xlsx student lists (Member B - M2).
 * Uses copyToCacheDirectory: true so Android content:// URIs are readable by expo-file-system.
 */
import { ERROR_CODES, err, ok } from '../contracts';

const XLSX_MIME_TYPES = Object.freeze([
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  '*/*',
]);

function resolveDocumentPicker(picker) {
  if (picker) return picker;
  return require('expo-document-picker');
}

/**
 * Opens the Android file picker to choose an Excel file.
 * Returns `{ cancelled: true }` when the user backs out cleanly.
 */
export async function pickExcelFile({ picker = null } = {}) {
  try {
    const docPicker = resolveDocumentPicker(picker);
    const result = await docPicker.getDocumentAsync({
      type: XLSX_MIME_TYPES,
      copyToCacheDirectory: true,
      multiple: false,
    });

    if (result?.canceled || !result?.assets || result.assets.length === 0) {
      return ok({ cancelled: true });
    }

    const asset = result.assets[0];
    return ok({
      uri: asset.uri,
      name: asset.name ?? 'students.xlsx',
      size: asset.size ?? 0,
    });
  } catch (error) {
    return err(ERROR_CODES.FILE_INVALID, 'Could not open file picker.', {
      cause: error.message,
    });
  }
}
