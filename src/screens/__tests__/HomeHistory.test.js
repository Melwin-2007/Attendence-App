import { fireEvent, render, waitFor } from '@testing-library/react-native';

import HistoryScreen from '../HistoryScreen';
import HomeScreen from '../HomeScreen';
import * as services from '../../services';

jest.mock('../../services', () => ({
  findUnfinishedSessions: jest.fn(),
  listClasses: jest.fn(),
  listSubjects: jest.fn(),
  resumeSession: jest.fn(),
  startSession: jest.fn(),
  cancelSession: jest.fn(),
  getStudentPercentages: jest.fn(),
  listSessionHistory: jest.fn(),
  getChangeLog: jest.fn(),
  getSessionState: jest.fn(),
  correctRecord: jest.fn(),
}));

describe('HomeScreen and HistoryScreen (Member C M4)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    services.listClasses.mockResolvedValue({ ok: true, data: [{ id: 1, name: 'CSE-3A' }] });
    services.listSubjects.mockResolvedValue({ ok: true, data: [{ id: 1, name: 'OS' }] });
  });

  it('should show unfinished session recovery banner on Home and navigate to RollCall on Resume', async () => {
    const navigation = { navigate: jest.fn(), addListener: jest.fn(() => jest.fn()) };
    services.findUnfinishedSessions.mockResolvedValue({
      ok: true,
      data: [
        {
          session: { id: 9, status: 'PAUSED' },
          className: 'CSE-3A',
          subjectName: 'OS',
          counts: { present: 60, absent: 5, unmarked: 35, total: 100 },
        },
      ],
    });
    services.resumeSession.mockResolvedValue({
      ok: true,
      data: { session: { id: 9, status: 'IN_PROGRESS' } },
    });

    const { getByTestId, getByText } = render(<HomeScreen navigation={navigation} />);
    await waitFor(() => getByTestId('recovery-banner'));
    expect(getByText(/65 of 100 marked/)).toBeTruthy();

    fireEvent.press(getByTestId('resume-session-9'));
    await waitFor(() => {
      expect(navigation.navigate).toHaveBeenCalledWith('RollCall', { sessionId: 9 });
    });
  });

  it('should display "—" (never NaN or 0%) when percentage is null and block empty correction reasons', async () => {
    services.getStudentPercentages.mockResolvedValue({
      ok: true,
      data: [
        { studentId: 1, rollNo: '001', usn: 'U1', name: 'No Sessions', isActive: 1, present: 0, absent: 0, percentage: null },
      ],
    });
    services.listSessionHistory.mockResolvedValue({
      ok: true,
      data: [
        { id: 1, subjectName: 'OS', sessionDate: '2026-12-20', slotNumber: 1, status: 'COMPLETED', counts: { present: 1, absent: 0, unmarked: 0, total: 1 } },
      ],
    });
    services.getChangeLog.mockResolvedValue({ ok: true, data: [] });
    services.getSessionState.mockResolvedValue({
      ok: true,
      data: {
        session: { id: 1, sessionDate: '2026-12-20', status: 'COMPLETED' },
        records: [{ id: 11, rollNoSnapshot: '001', usnSnapshot: 'U1', nameSnapshot: 'Alice', status: 'P' }],
      },
    });

    const { getByText, getByTestId } = render(<HistoryScreen />);
    await waitFor(() => expect(getByText('—')).toBeTruthy());

    // Open Sessions tab -> tap session -> tap student -> try saving without reason.
    fireEvent.press(getByText('Sessions'));
    await waitFor(() => getByText(/2026-12-20/));
    fireEvent.press(getByText(/2026-12-20/));
    await waitFor(() => getByText(/001 — Alice/));
    fireEvent.press(getByText(/001 — Alice/));
    await waitFor(() => getByTestId('save-correction-button'));

    fireEvent.press(getByTestId('save-correction-button'));
    await waitFor(() => getByText(/A reason is required/));
    expect(services.correctRecord).not.toHaveBeenCalled();
  });
});
