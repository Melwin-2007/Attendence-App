import { fireEvent, render, waitFor } from '@testing-library/react-native';

import ExportScreen from '../ExportScreen';
import * as services from '../../services';

jest.mock('../../services', () => ({
  listSemesters: jest.fn(),
  listClasses: jest.fn(),
  exportClassSemesterWorkbook: jest.fn(),
  shareFile: jest.fn(),
  createBackup: jest.fn(),
  pickExcelFile: jest.fn(),
  inspectBackupFile: jest.fn(),
  restoreBackup: jest.fn(),
}));

describe('ExportScreen & BackupRestore (Member C M5 & M6)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    services.listSemesters.mockResolvedValue({ ok: true, data: [{ id: 1, name: 'Sem 3' }] });
    services.listClasses.mockResolvedValue({ ok: true, data: [{ id: 1, name: 'CSE-3A' }] });
  });

  it('should always show external-storage reminder and reassure data safety when export fails', async () => {
    services.exportClassSemesterWorkbook.mockResolvedValue({
      ok: false,
      error: { code: 'STORAGE_FULL', message: 'Not enough storage space.' },
    });

    const { getByTestId, getByText } = render(<ExportScreen />);
    await waitFor(
      () => {
        expect(getByTestId('export-excel-button').props.accessibilityState.disabled).toBe(false);
      },
      { timeout: 5000 }
    );

    expect(getByTestId('backup-reminder')).toBeTruthy();
    expect(getByText(/Save your backup file outside this phone/)).toBeTruthy();

    fireEvent.press(getByTestId('export-excel-button'));
    await waitFor(() => getByTestId('export-error-banner'));
    expect(getByText(/still safely saved/i)).toBeTruthy();
  });

  it('should show Share Workbook button on successful export', async () => {
    services.exportClassSemesterWorkbook.mockResolvedValue({
      ok: true,
      data: {
        fileUri: 'file://report.xlsx',
        fileName: 'CSE-3A_Sem3.xlsx',
        byteSize: 20480,
        sheetNames: ['README', 'Student Master', 'OS', 'Summary', 'Session Log', 'Change Log'],
      },
    });
    services.shareFile.mockResolvedValue({ ok: true, data: { shared: true } });

    const { getByTestId } = render(<ExportScreen />);
    await waitFor(() => {
      expect(getByTestId('export-excel-button').props.accessibilityState.disabled).toBe(false);
    });

    fireEvent.press(getByTestId('export-excel-button'));
    await waitFor(() => getByTestId('share-workbook-button'));

    fireEvent.press(getByTestId('share-workbook-button'));
    await waitFor(() => {
      expect(services.shareFile).toHaveBeenCalledTimes(1);
    });
  });

  it('should reject invalid backup file and require TWO confirmations before restoring a valid backup', async () => {
    services.pickExcelFile.mockResolvedValue({
      ok: true,
      data: { uri: 'file://bad.db', name: 'bad.db', size: 100 },
    });
    services.inspectBackupFile.mockResolvedValueOnce({
      ok: true,
      data: {
        valid: false,
        error: { code: 'FILE_INVALID', message: 'This file is not a valid backup.' },
      },
    });

    const { getByTestId, getByText } = render(<ExportScreen />);
    await waitFor(() => getByTestId('restore-backup-button'));

    fireEvent.press(getByTestId('restore-backup-button'));
    await waitFor(() => getByText(/not a valid backup/i));
    expect(services.restoreBackup).not.toHaveBeenCalled();

    // Now simulate valid backup -> requires Step 1 AND Step 2 confirmation.
    services.pickExcelFile.mockResolvedValue({
      ok: true,
      data: { uri: 'file://good.db', name: 'good.db', size: 4096 },
    });
    services.inspectBackupFile.mockResolvedValueOnce({
      ok: true,
      data: {
        valid: true,
        schemaVersion: 1,
        counts: { students: 100, sessions: 12 },
      },
    });
    services.restoreBackup.mockResolvedValue({ ok: true, data: { restored: true } });

    fireEvent.press(getByTestId('restore-backup-button'));
    await waitFor(() => getByTestId('restore-step1-continue'));
    expect(services.restoreBackup).not.toHaveBeenCalled();

    fireEvent.press(getByTestId('restore-step1-continue'));
    await waitFor(() => getByTestId('restore-step2-confirm'));
    expect(services.restoreBackup).not.toHaveBeenCalled();

    fireEvent.press(getByTestId('restore-step2-confirm'));
    await waitFor(() => getByTestId('restore-success'));
    expect(services.restoreBackup).toHaveBeenCalledWith({ fileUri: 'file://good.db' });
  });
});
