import { fireEvent, render, waitFor } from '@testing-library/react-native';

import ReviewScreen from '../ReviewScreen';
import * as services from '../../services';

jest.mock('../../services', () => ({
  getSessionState: jest.fn(),
  correctRecord: jest.fn(),
  submitSession: jest.fn(),
  undoLastAction: jest.fn(),
  cancelSession: jest.fn(),
}));

describe('ReviewScreen (Member C M3)', () => {
  const navigation = { navigate: jest.fn(), replace: jest.fn() };
  const route = { params: { sessionId: 5 } };

  beforeEach(() => {
    jest.clearAllMocks();
    services.getSessionState.mockResolvedValue({
      ok: true,
      data: {
        session: { id: 5, status: 'REVIEW', currentPosition: 3, totalStudents: 3 },
        records: [
          { id: 1, rollNoSnapshot: '001', usnSnapshot: 'U1', nameSnapshot: 'A', status: 'P' },
          { id: 2, rollNoSnapshot: '002', usnSnapshot: 'U2', nameSnapshot: 'B', status: 'A' },
          { id: 3, rollNoSnapshot: '003', usnSnapshot: 'U3', nameSnapshot: 'C', status: null },
        ],
        counts: { present: 1, absent: 1, unmarked: 1, total: 3 },
        canUndo: true,
      },
    });
    services.submitSession.mockResolvedValue({
      ok: true,
      data: {
        session: { id: 5, status: 'COMPLETED' },
        counts: { present: 1, absent: 1, unmarked: 1, total: 3 },
      },
    });
  });

  it('should warn before submitting unmarked students and keep them blank until confirmed', async () => {
    const { getByTestId, getByText } = render(<ReviewScreen navigation={navigation} route={route} />);
    await waitFor(() => getByTestId('submit-attendance-button'));

    fireEvent.press(getByTestId('submit-attendance-button'));
    await waitFor(() => getByTestId('confirm-unmarked-submit'));
    expect(getByText(/stay BLANK \(NOT Absent\)/i)).toBeTruthy();
    expect(services.submitSession).not.toHaveBeenCalled();

    fireEvent.press(getByTestId('confirm-unmarked-submit'));
    await waitFor(() => getByTestId('review-submitted'));
    expect(services.submitSession).toHaveBeenCalledWith({ sessionId: 5, allowUnmarked: true });
  });
});
