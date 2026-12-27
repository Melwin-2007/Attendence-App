import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import RollCallScreen from '../RollCallScreen';
import * as services from '../../services';

jest.mock('../../services', () => ({
  getSessionState: jest.fn(),
  markStudent: jest.fn(),
  undoLastAction: jest.fn(),
  pauseSession: jest.fn(),
  goToReview: jest.fn(),
  cancelSession: jest.fn(),
}));

describe('RollCallScreen (Member C M3)', () => {
  const navigation = {
    navigate: jest.fn(),
    replace: jest.fn(),
    addListener: jest.fn(() => jest.fn()),
  };
  const route = { params: { sessionId: 7 } };

  beforeEach(() => {
    jest.clearAllMocks();
    services.getSessionState.mockResolvedValue({
      ok: true,
      data: {
        session: { id: 7, status: 'IN_PROGRESS', currentPosition: 0, totalStudents: 2 },
        currentRecord: {
          id: 101,
          rollNoSnapshot: '001',
          usnSnapshot: '1RV24CS001',
          nameSnapshot: 'Aarav Sharma',
        },
        records: [],
        counts: { present: 0, absent: 0, unmarked: 2, total: 2 },
        canUndo: false,
      },
    });
  });

  it('should call markStudent EXACTLY ONCE on a fast synchronous double-tap on ABSENT', async () => {
    let resolveMark;
    services.markStudent.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveMark = resolve;
        })
    );

    const { getByTestId } = render(<RollCallScreen navigation={navigation} route={route} />);
    await waitFor(() => getByTestId('mark-absent-button'), { timeout: 5000 });

    const absentBtn = getByTestId('mark-absent-button');
    // Fire two synchronous presses back-to-back before the first promise resolves.
    fireEvent.press(absentBtn);
    fireEvent.press(absentBtn);

    expect(services.markStudent).toHaveBeenCalledTimes(1);
    expect(getByTestId('mark-absent-button').props.accessibilityState.disabled).toBe(true);
    expect(getByTestId('mark-present-button').props.accessibilityState.disabled).toBe(true);

    await act(async () => {
      resolveMark({
        ok: true,
        data: {
          session: { id: 7, status: 'IN_PROGRESS', currentPosition: 1, totalStudents: 2 },
          currentRecord: {
            id: 102,
            rollNoSnapshot: '002',
            usnSnapshot: '1RV24CS002',
            nameSnapshot: 'Diya Nair',
          },
          counts: { present: 0, absent: 1, unmarked: 1, total: 2 },
          canUndo: true,
        },
      });
    });

    await waitFor(() => {
      expect(getByTestId('current-roll-no').props.children).toBe('002');
    });
  });

  it('should restore the previous student when tapping Undo', async () => {
    services.getSessionState.mockResolvedValue({
      ok: true,
      data: {
        session: { id: 7, status: 'IN_PROGRESS', currentPosition: 1, totalStudents: 2 },
        currentRecord: {
          id: 102,
          rollNoSnapshot: '002',
          usnSnapshot: '1RV24CS002',
          nameSnapshot: 'Diya Nair',
        },
        records: [],
        counts: { present: 0, absent: 1, unmarked: 1, total: 2 },
        canUndo: true,
      },
    });
    services.undoLastAction.mockResolvedValue({
      ok: true,
      data: {
        session: { id: 7, status: 'IN_PROGRESS', currentPosition: 0, totalStudents: 2 },
        currentRecord: {
          id: 101,
          rollNoSnapshot: '001',
          usnSnapshot: '1RV24CS001',
          nameSnapshot: 'Aarav Sharma',
        },
        counts: { present: 0, absent: 0, unmarked: 2, total: 2 },
        canUndo: false,
      },
    });

    const { getByTestId } = render(<RollCallScreen navigation={navigation} route={route} />);
    await waitFor(() => getByTestId('undo-button'));

    fireEvent.press(getByTestId('undo-button'));
    await waitFor(() => {
      expect(getByTestId('current-roll-no').props.children).toBe('001');
    });
    expect(services.undoLastAction).toHaveBeenCalledTimes(1);
  });
});
