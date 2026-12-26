/**
 * Expo SDK 58 file IO and sharing adapter for Member B (Excel).
 * Uses ONLY the modern object-oriented expo-file-system API:
 *   import { File, Directory, Paths } from 'expo-file-system';
 * Never imports expo-file-system/legacy.
 * File.write() is async in SDK 58 (always await it).
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

const EXPORTS_DIR_NAME = 'exports';

function ensureExportsDir() {
  const dir = new Directory(Paths.document, EXPORTS_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true });
  }
  return dir;
}

function toUint8Array(bytes) {
  if (bytes instanceof Uint8Array) {
    return bytes;
  }
  if (bytes instanceof ArrayBuffer) {
    return new Uint8Array(bytes);
  }
  if (ArrayBuffer.isView(bytes)) {
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  throw new Error('Expected binary bytes (Uint8Array or ArrayBuffer).');
}

export function createExpoFileIo() {
  return {
    async readBytes(fileUri) {
      const file = new File(fileUri);
      if (!file.exists) {
        return { exists: false, size: 0, bytes: new Uint8Array(0) };
      }
      const bytes = await file.bytes();
      return {
        exists: true,
        size: bytes.byteLength,
        bytes: toUint8Array(bytes),
      };
    },

    async writeCacheTemp(fileName, bytes) {
      const tempFile = new File(Paths.cache, fileName);
      if (tempFile.exists) {
        tempFile.delete();
      }
      const data = toUint8Array(bytes);
      await tempFile.write(data);
      return {
        uri: tempFile.uri,
        size: tempFile.size ?? data.byteLength,
      };
    },

    async deleteFile(fileUri) {
      const file = new File(fileUri);
      if (file.exists) {
        file.delete();
      }
    },

    async writeExportAtomic(targetFileName, tempFileName, bytes, verifyBytesFn) {
      const dir = ensureExportsDir();
      const tempFile = new File(dir, tempFileName);
      const targetFile = new File(dir, targetFileName);
      const data = toUint8Array(bytes);

      if (tempFile.exists) {
        tempFile.delete();
      }

      try {
        await tempFile.write(data);
        if (!tempFile.exists || (tempFile.size ?? 0) <= 0) {
          throw new Error('Temporary export file is missing or empty.');
        }

        const writtenBytes = await tempFile.bytes();
        if (typeof verifyBytesFn === 'function') {
          await verifyBytesFn(toUint8Array(writtenBytes));
        }

        // Only replace the previous export AFTER the new file is verified readable.
        if (targetFile.exists) {
          targetFile.delete();
        }
        tempFile.move(targetFile);

        return {
          fileUri: targetFile.uri,
          fileName: targetFileName,
          byteSize: targetFile.size ?? writtenBytes.byteLength,
        };
      } catch (error) {
        if (tempFile.exists) {
          try {
            tempFile.delete();
          } catch (_cleanupError) {
            // Preserve the original export failure.
          }
        }
        throw error;
      }
    },

    async shareFile({ fileUri, mimeType, dialogTitle }) {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        throw new Error('Sharing is not available on this device.');
      }
      await Sharing.shareAsync(fileUri, {
        mimeType:
          mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        dialogTitle: dialogTitle || 'Share Attendance File',
      });
      return { shared: true };
    },
  };
}
