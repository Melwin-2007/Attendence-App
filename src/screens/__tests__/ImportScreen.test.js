import { fireEvent, render, waitFor } from '@testing-library/react-native';

import ImportScreen from '../ImportScreen';
import * as services from '../../services';

jest.mock('../../services', () => ({
  listClasses: jest.fn(),
  pickExcelFile: jest.fn(),
  previewStudentImport: jest.fn(),
  confirmStudentImport: jest.fn(),
}));

describe('ImportScreen (Member C M2)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    services.listClasses.mockResolvedValue({
      ok: true,
      data: [{ id: 1, name: 'CSE-3A' }],
    });
    services.pickExcelFile.mockResolvedValue({
      ok: true,
      data: { uri: 'file://students.xlsx', name: 'students.xlsx', size: 1024 },
    });
  });

  it('should render row-numbered errors and disable Confirm when errors exist', async () => {
    services.previewStudentImport.mockResolvedValue({
      ok: true,
      data: {
        validRows: [{ rollNo: '001', usn: '1RV24CS001', name: 'Alice' }],
        errors: [
          { rowNumber: 4, message: 'Row 4: Duplicate Roll No "002".' },
          { rowNumber: 7, message: 'Row 7: Student Name is missing.' },
        ],
        warnings: [],
        headers: ['Roll No', 'USN', 'Name'],
        detectedMapping: { rollNo: 0, usn: 1, name: 2 },
        needsManualMapping: false,
        existingRosterCount: 0,
      },
    });

    const { getByTestId, getByText } = render(<ImportScreen />);
    await waitFor(() => getByTestId('pick-excel-button'));

    fireEvent.press(getByTestId('pick-excel-button'));
    await waitFor(() => getByTestId('import-error-list'));

    expect(getByText(/Row 4: Duplicate Roll No/)).toBeTruthy();
    expect(getByText(/Row 7: Student Name is missing/)).toBeTruthy();

    const confirmBtn = getByTestId('confirm-import-button');
    expect(confirmBtn.props.accessibilityState.disabled).toBe(true);
    fireEvent.press(confirmBtn);
    expect(services.confirmStudentImport).not.toHaveBeenCalled();
  });

  it('should require explicit overwrite confirmation when class already has a roster', async () => {
    services.previewStudentImport.mockResolvedValue({
      ok: true,
      data: {
        validRows: [{ rollNo: '001', usn: '1RV24CS001', name: 'Alice' }],
        errors: [],
        warnings: [],
        headers: ['Roll No', 'USN', 'Name'],
        detectedMapping: { rollNo: 0, usn: 1, name: 2 },
        needsManualMapping: false,
        existingRosterCount: 10,
      },
    });
    services.confirmStudentImport.mockResolvedValue({
      ok: true,
      data: { added: 0, updated: 1, deactivated: 9, reactivated: 0, totalActive: 1 },
    });

    const { getByTestId, getByText } = render(<ImportScreen />);
    await waitFor(() => getByTestId('pick-excel-button'));

    fireEvent.press(getByTestId('pick-excel-button'));
    await waitFor(() => getByTestId('confirm-import-button'));

    const confirmBtn = getByTestId('confirm-import-button');
    expect(confirmBtn.props.accessibilityState.disabled).toBe(false);

    fireEvent.press(confirmBtn);
    await waitFor(() => getByTestId('overwrite-confirm-button'));
    expect(services.confirmStudentImport).not.toHaveBeenCalled();
    expect(getByText(/Update existing class roster/)).toBeTruthy();

    fireEvent.press(getByTestId('overwrite-confirm-button'));
    await waitFor(() => getByTestId('import-success'));
    expect(services.confirmStudentImport).toHaveBeenCalledTimes(1);
  });
});
