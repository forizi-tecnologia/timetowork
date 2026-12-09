import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoadingProvider } from '@/contexts/LoadingContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { PreferencesProvider } from '@/contexts/PreferencesContext';
import { scheduleService } from '@/services/scheduleService';
import { sessionService } from '@/services/sessionService';
import type { WorkBalanceDto, WorkScheduleDto, WorkSessionDto } from '@/types/work';
import { getTodayWorkDate, localHHMMToIso } from '@/utils/timeTracking';
import { DashboardPage } from '../DashboardPage';

vi.mock('@/services/sessionService', () => ({
  sessionService: {
    getByDate: vi.fn(),
    getBalance: vi.fn(),
    upsertByDate: vi.fn(),
    clearEventCascade: vi.fn(),
    addTimeOff: vi.fn(),
    removeTimeOff: vi.fn(),
  },
}));

vi.mock('@/services/scheduleService', () => ({
  scheduleService: {
    getSchedule: vi.fn(),
    updateSchedule: vi.fn(),
  },
}));

const TODAY = getTodayWorkDate();

const DEFAULT_SCHEDULE: WorkScheduleDto = {
  id: 'sched-1',
  timezone: 'America/Sao_Paulo',
  scheduleType: 'SPLIT',
  workingDays: [1, 2, 3, 4, 5],
  expectedStartTime: '08:30',
  expectedLunchStart: '13:00',
  expectedLunchEnd: '14:00',
  expectedEndTime: '17:30',
  expectedDailyMinutes: 480,
  minLunchMinutes: 60,
};

function makeBalance(overrides: Partial<WorkBalanceDto> = {}): WorkBalanceDto {
  return {
    untilDate: TODAY,
    completedDays: 0,
    totalWorkedMinutes: 0,
    totalExpectedMinutes: 0,
    netMinutes: 0,
    extraMinutes: 0,
    owedMinutes: 0,
    ...overrides,
  };
}

function makeSession(overrides: Partial<WorkSessionDto> = {}): WorkSessionDto {
  return {
    id: 'session-1',
    workDate: TODAY,
    startTime: null,
    lunchTime: null,
    returnTime: null,
    endTime: null,
    notes: null,
    timeOffs: [],
    ...overrides,
  };
}

function renderDashboard() {
  return render(
    <PreferencesProvider>
      <NotificationProvider>
        <LoadingProvider>
          <DashboardPage />
        </LoadingProvider>
      </NotificationProvider>
    </PreferencesProvider>,
  );
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(scheduleService.getSchedule).mockResolvedValue(DEFAULT_SCHEDULE);
    vi.mocked(sessionService.getByDate).mockResolvedValue(makeSession({ id: null }));
    vi.mocked(sessionService.getBalance).mockResolvedValue(makeBalance());
  });

  it('should display extra hours and hours owed badges and keep expected finish --:-- until 3 times exist', async () => {
    vi.mocked(sessionService.getBalance).mockResolvedValue(
      makeBalance({ extraMinutes: 45, owedMinutes: 0 }),
    );
    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:30'),
        lunchTime: localHHMMToIso(TODAY, '12:00'),
      }),
    );

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('+45m')).toBeInTheDocument();
    });
    expect(screen.getByText('0m')).toBeInTheDocument();
    expect(screen.queryByText('17:30')).not.toBeInTheDocument();
  });

  it('should open empty centered modal with Cancel and Save and persist entry', async () => {
    const user = userEvent.setup();
    vi.mocked(sessionService.upsertByDate).mockResolvedValue(
      makeSession({ startTime: localHHMMToIso(TODAY, '08:30') }),
    );

    renderDashboard();

    await waitFor(() => {
      expect(sessionService.getByDate).toHaveBeenCalled();
    });

    await user.click(screen.getByRole('button', { name: 'Edit Start manually' }));
    const dialog = screen.getByRole('dialog');

    expect(within(dialog).queryByRole('button', { name: 'Close modal' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeInTheDocument();

    const hourInput = within(dialog).getByLabelText('Start time') as HTMLInputElement;
    expect(hourInput.value).toBe('');

    await user.type(hourInput, '0830');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(sessionService.upsertByDate).toHaveBeenCalledWith(TODAY, {
        startTime: localHHMMToIso(TODAY, '08:30'),
      });
    });

    expect(screen.getByText('08:30')).toBeInTheDocument();
  });

  it('should show expected finish once first 3 events exist, reset to --:-- when End is set, and confirm cascading clear', async () => {
    const user = userEvent.setup();
    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:30'),
        lunchTime: localHHMMToIso(TODAY, '12:00'),
        returnTime: localHHMMToIso(TODAY, '13:00'),
        endTime: null,
      }),
    );
    vi.mocked(sessionService.upsertByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:30'),
        lunchTime: localHHMMToIso(TODAY, '12:00'),
        returnTime: localHHMMToIso(TODAY, '13:00'),
        endTime: localHHMMToIso(TODAY, '17:45'),
      }),
    );
    vi.mocked(sessionService.clearEventCascade).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:30'),
        lunchTime: localHHMMToIso(TODAY, '12:00'),
        returnTime: null,
        endTime: null,
      }),
    );

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('17:30')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Edit End manually' }));
    const editDialog = screen.getByRole('dialog');
    await user.type(within(editDialog).getByLabelText('End time'), '1745');
    await user.click(within(editDialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(screen.getByText('17:45')).toBeInTheDocument();
    });
    expect(screen.queryByText('17:30')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear Return' }));
    const confirmDialog = screen.getByRole('dialog');
    expect(within(confirmDialog).getByText(/will also delete End/i)).toBeInTheDocument();

    await user.click(within(confirmDialog).getByRole('button', { name: 'Clear timers' }));

    await waitFor(() => {
      expect(sessionService.clearEventCascade).toHaveBeenCalledWith(TODAY, 'return');
    });

    expect(screen.queryByText('13:00')).not.toBeInTheDocument();
    expect(screen.queryByText('17:45')).not.toBeInTheDocument();
  });

  it('should lock all edit fields on another day until unlocked via lock button', async () => {
    const user = userEvent.setup();
    vi.mocked(sessionService.getByDate).mockResolvedValue(makeSession({ id: null }));

    renderDashboard();

    await waitFor(() => {
      expect(sessionService.getByDate).toHaveBeenCalledWith(TODAY);
    });

    const dateInput = screen.getByLabelText('Select work date');
    fireEvent.change(dateInput, { target: { value: '2026-12-08' } });

    await waitFor(() => {
      expect(sessionService.getByDate).toHaveBeenCalledWith('2026-12-08');
    });

    expect(screen.getByRole('button', { name: 'Record Start now' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Edit Start manually' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Unlock day for editing' }));

    expect(screen.getByRole('button', { name: 'Record Start now' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Edit Start manually' })).toBeEnabled();
  });

  it('should preview live time off duration after entering start and end times without saving', async () => {
    const user = userEvent.setup();
    renderDashboard();

    await waitFor(() => {
      expect(sessionService.getByDate).toHaveBeenCalledWith(TODAY);
    });

    await user.click(screen.getByRole('button', { name: 'Manual' }));
    expect(screen.getByLabelText('Time off duration')).toHaveTextContent('--');

    await user.type(screen.getByLabelText(/^Start time/, { selector: 'input' }), '1000');
    await user.type(screen.getByLabelText(/^End time/, { selector: 'input' }), '1115');

    expect(screen.getByLabelText('Time off duration')).toHaveTextContent('1h 15m');
    expect(sessionService.addTimeOff).not.toHaveBeenCalled();
  });
});
