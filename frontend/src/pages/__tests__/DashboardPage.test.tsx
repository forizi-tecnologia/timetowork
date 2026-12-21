import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import { LoadingProvider } from '@/contexts/LoadingContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { PreferencesProvider } from '@/contexts/PreferencesContext';
import { scheduleService } from '@/services/scheduleService';
import { sessionService } from '@/services/sessionService';
import type { WorkBalanceDto, WorkScheduleDto, WorkSessionDto } from '@/types/work';
import {
  formatWorkDateDDMMYYYY,
  getTodayWorkDate,
  localHHMMToIso,
} from '@/utils/timeTracking';
import { DashboardPage } from '../DashboardPage';

vi.mock('@/services/sessionService', () => ({
  sessionService: {
    getByDate: vi.fn(),
    getBalance: vi.fn(),
    upsertByDate: vi.fn(),
    clearEventCascade: vi.fn(),
    addTimeOff: vi.fn(),
    updateTimeOff: vi.fn(),
    removeTimeOff: vi.fn(),
    startSnackBreak: vi.fn(),
    stopSnackBreak: vi.fn(),
    updateSnackBreak: vi.fn(),
    removeSnackBreak: vi.fn(),
    recordActivityBeacon: vi.fn(),
    reconcileAutoEnd: vi.fn(),
    confirmAutoEnd: vi.fn(),
  },
}));

vi.mock('@/services/scheduleService', () => ({
  scheduleService: {
    getSchedule: vi.fn(),
    updateSchedule: vi.fn(),
  },
}));

const TODAY = getTodayWorkDate();
const TODAY_MONTH = TODAY.slice(0, 7);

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
  minOvertimeMinutes: 12,
  minOwedMinutes: 12,
  snackBreakMode: 'TWO_PERIODS',
  snackBreakMinutes: 15,
};

function makeBalance(overrides: Partial<WorkBalanceDto> = {}): WorkBalanceDto {
  return {
    month: TODAY_MONTH,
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
    snackBreaks: [],
    ...overrides,
  };
}

function renderDashboard() {
  return render(
    <I18nProvider>
      <PreferencesProvider>
        <NotificationProvider>
          <LoadingProvider>
            <DashboardPage />
          </LoadingProvider>
        </NotificationProvider>
      </PreferencesProvider>
    </I18nProvider>,
  );
}

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('DashboardPage', () => {
  let storage: Storage;

  beforeEach(() => {
    vi.clearAllMocks();
    storage = createMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: storage,
    });
    storage.setItem(LOCALE_STORAGE_KEY, 'en-US');
    vi.mocked(scheduleService.getSchedule).mockResolvedValue(DEFAULT_SCHEDULE);
    vi.mocked(sessionService.getByDate).mockResolvedValue(makeSession({ id: null }));
    vi.mocked(sessionService.getBalance).mockResolvedValue(makeBalance());
    vi.mocked(sessionService.reconcileAutoEnd).mockResolvedValue({ pendingConfirmations: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('should render daily summary, live lunch status, and monthly totals in the redesigned cards', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(localHHMMToIso(TODAY, '12:25')));

    vi.mocked(sessionService.getBalance).mockResolvedValue(
      makeBalance({ completedDays: 3, totalWorkedMinutes: 1440, extraMinutes: 45, owedMinutes: 0 }),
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
    expect(screen.getByText('Day Summary')).toBeInTheDocument();
    expect(screen.getByText('Live Timer & Quick Punch')).toBeInTheDocument();
    expect(screen.getByText('Day Timeline')).toBeInTheDocument();
    expect(screen.getByText(formatWorkDateDDMMYYYY(TODAY))).toBeInTheDocument();
    expect(screen.getByText('Snack break')).toBeInTheDocument();
    expect(screen.getByText('25m')).toBeInTheDocument();
    expect(screen.getByText('3 days')).toBeInTheDocument();
    expect(screen.queryByText('Total Worked')).not.toBeInTheDocument();
    expect(screen.getByText('Morning')).toBeInTheDocument();
    expect(screen.getAllByText('3h 30m')).toHaveLength(3);
    expect(screen.getByText('Afternoon')).toBeInTheDocument();
    expect(screen.getByText('Time off')).toBeInTheDocument();
    expect(screen.getAllByText('Worked')).toHaveLength(2);
    expect(screen.getAllByText('0m')).toHaveLength(6);
    expect(screen.getAllByText('--:--').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('--')).not.toBeInTheDocument();
    expect(screen.queryByText('17:30')).not.toBeInTheDocument();
  });

  it('should display 0m for all empty summary metrics and timer while keeping --:-- on timeline and finish pill', async () => {
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Day Summary')).toBeInTheDocument();
    });

    expect(screen.getAllByText('0m')).toHaveLength(11);
    expect(screen.getAllByText('--:--')).toHaveLength(5);
    expect(screen.queryByText('--')).not.toBeInTheDocument();
  });

  it('should open empty centered modal with Cancel and Save and persist entry', async () => {
    const user = userEvent.setup();
    vi.mocked(sessionService.upsertByDate).mockResolvedValue(
      makeSession({ startTime: localHHMMToIso(TODAY, '08:30') }),
    );

    renderDashboard();

    await waitFor(() => {
      expect(sessionService.getByDate).toHaveBeenCalledWith(TODAY);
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

  it('should lock all edit fields on another day and request monthly balance for selected month', async () => {
    const user = userEvent.setup();
    vi.mocked(sessionService.getByDate).mockResolvedValue(makeSession({ id: null }));

    renderDashboard();

    await waitFor(() => {
      expect(sessionService.getByDate).toHaveBeenCalledWith(TODAY);
    });

    const [year, month] = TODAY.split('-').map(Number);
    const prevDate = new Date(Date.UTC(year, month - 2, 20));
    const prevIso = prevDate.toISOString().slice(0, 10);
    const prevMonth = prevIso.slice(0, 7);
    const prevButtonLabel = formatWorkDateDDMMYYYY(prevIso);

    await user.click(screen.getByRole('button', { name: 'Select work date' }));
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    await user.click(screen.getByRole('button', { name: prevButtonLabel }));

    await waitFor(() => {
      expect(sessionService.getByDate).toHaveBeenCalledWith(prevIso);
      expect(sessionService.getBalance).toHaveBeenCalledWith(prevMonth);
    });

    const lockedButtons = screen.getAllByRole('button', {
      name: 'This date is read-only. Unlock it to record entries.',
    });
    expect(lockedButtons).toHaveLength(9);
    for (const button of lockedButtons)
      expect(button).toBeDisabled();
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

  it('should edit an existing time off entry via modal and persist update', async () => {
    const user = userEvent.setup();
    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:30'),
        timeOffs: [
          {
            id: 'to-1',
            workSessionId: 'session-1',
            startTime: localHHMMToIso(TODAY, '10:00'),
            endTime: localHHMMToIso(TODAY, '10:30'),
            reason: 'Coffee',
          },
        ],
      }),
    );
    vi.mocked(sessionService.updateTimeOff).mockResolvedValue({
      id: 'to-1',
      workSessionId: 'session-1',
      startTime: localHHMMToIso(TODAY, '10:00'),
      endTime: localHHMMToIso(TODAY, '10:45'),
      reason: 'Doctor',
    });

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('1 entry · 30m')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Manual' }));
    await user.click(screen.getByRole('button', { name: 'Edit time off 10:00 to 10:30' }));

    const dialog = screen.getByRole('dialog');
    const endHourInput = within(dialog).getByLabelText(/^End time/, { selector: 'input' });
    const endMinuteInput = within(dialog).getByLabelText('Minutes (End time)');
    await user.clear(endHourInput);
    await user.clear(endMinuteInput);
    await user.type(endHourInput, '1045');

    const reasonInput = within(dialog).getByLabelText('Reason');
    await user.clear(reasonInput);
    await user.type(reasonInput, 'Doctor');

    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(sessionService.updateTimeOff).toHaveBeenCalledWith('to-1', {
        startTime: localHHMMToIso(TODAY, '10:00'),
        endTime: localHHMMToIso(TODAY, '10:45'),
        reason: 'Doctor',
      });
    });

    expect(screen.getByText('10:00 – 10:45')).toBeInTheDocument();
    expect(screen.getByText('Doctor')).toBeInTheDocument();
  });

  it('should render localized Portuguese (pt-BR) labels when pt-BR locale is active', async () => {
    storage.setItem(LOCALE_STORAGE_KEY, 'pt-BR');
    vi.mocked(sessionService.getBalance).mockResolvedValue(
      makeBalance({ completedDays: 3, extraMinutes: 30, owedMinutes: 0 }),
    );
    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:30'),
      }),
    );

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Resumo do Dia')).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Registro de Ponto' })).toBeInTheDocument();
    expect(screen.getByText('Contador ao Vivo e Registro Rápido')).toBeInTheDocument();
    expect(screen.getByText('Linha do Tempo do Dia')).toBeInTheDocument();
    expect(screen.getByText('Manhã')).toBeInTheDocument();
    expect(screen.getByText('Tarde')).toBeInTheDocument();
    expect(screen.getByText('Lanche')).toBeInTheDocument();
    expect(screen.getAllByText('Trabalhado')).toHaveLength(2);
    expect(screen.getByText('3 dias')).toBeInTheDocument();
    expect(screen.getByText('Nenhuma ausência registrada')).toBeInTheDocument();
  });

  it('should support quick punch for next pending step and open manual modal for next pending step', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(localHHMMToIso(TODAY, '12:00')));
    const user = userEvent.setup();
    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:30'),
      }),
    );
    vi.mocked(sessionService.upsertByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:30'),
        lunchTime: localHHMMToIso(TODAY, '12:00'),
      }),
    );

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Record Lunch' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Enter Lunch time manually' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Set Lunch time')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('button', { name: 'Record Lunch' }));
    await waitFor(() => {
      expect(sessionService.upsertByDate).toHaveBeenCalledTimes(1);
    });
  });

  it('should display non-working day overtime notice on weekend and hide it on scheduled working days', async () => {
    const user = userEvent.setup();
    vi.mocked(sessionService.getByDate).mockResolvedValue(makeSession({ id: null }));

    renderDashboard();

    await waitFor(() => {
      expect(sessionService.getByDate).toHaveBeenCalledWith(TODAY);
    });

    const [year, month] = TODAY.split('-').map(Number);
    let saturdayIso = '';
    let fridayIso = '';

    for (let day = 1; day <= 28; day++) {
      const candidate = new Date(Date.UTC(year, month - 1, day));
      const isoWeekday = candidate.getUTCDay() === 0 ? 7 : candidate.getUTCDay();
      const iso = candidate.toISOString().slice(0, 10);

      if (isoWeekday === 6 && !saturdayIso) saturdayIso = iso;
      if (isoWeekday === 5 && !fridayIso) fridayIso = iso;
    }

    await user.click(screen.getByRole('button', { name: 'Select work date' }));
    await user.click(screen.getByRole('button', { name: formatWorkDateDDMMYYYY(saturdayIso) }));
    await waitFor(() => {
      expect(
        screen.getByText('Non-working day · hours count as overtime'),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Select work date' }));
    await user.click(screen.getByRole('button', { name: formatWorkDateDDMMYYYY(fridayIso) }));
    await waitFor(() => {
      expect(
        screen.queryByText('Non-working day · hours count as overtime'),
      ).not.toBeInTheDocument();
    });
  });

  it('should save HH:00 when typing only the hour and pressing Enter in the manual entry modal', async () => {
    const user = userEvent.setup();
    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:30'),
      }),
    );
    vi.mocked(sessionService.upsertByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:30'),
        lunchTime: localHHMMToIso(TODAY, '13:00'),
      }),
    );

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('08:30')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Edit Lunch manually' }));

    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText('Lunch time'), '13{Enter}');

    await waitFor(() => {
      expect(sessionService.upsertByDate).toHaveBeenCalledWith(TODAY, {
        lunchTime: localHHMMToIso(TODAY, '13:00'),
      });
    });

    expect(screen.getByText('13:00')).toBeInTheDocument();
  });

  it('should start snack break countdown, keep live pill running after minimizing, and complete within allowance', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(localHHMMToIso(TODAY, '10:00')));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:30'),
      }),
    );
    vi.mocked(sessionService.startSnackBreak).mockResolvedValue({
      snackBreak: {
        id: 'sb-1',
        workSessionId: 'session-1',
        period: 'MORNING',
        startTime: localHHMMToIso(TODAY, '10:00'),
        endTime: null,
      },
    });
    vi.mocked(sessionService.stopSnackBreak).mockResolvedValue({
      snackBreak: {
        id: 'sb-1',
        workSessionId: 'session-1',
        period: 'MORNING',
        startTime: localHHMMToIso(TODAY, '10:00'),
        endTime: localHHMMToIso(TODAY, '10:12'),
      },
      generatedTimeOff: null,
    });

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Start snack' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Start snack' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Snack Break')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Start' }));

    await waitFor(() => {
      expect(sessionService.startSnackBreak).toHaveBeenCalledWith(TODAY);
    });
    expect(within(dialog).getByTestId('snack-countdown')).toHaveTextContent('15:00');

    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    await waitFor(() => {
      expect(within(dialog).getByTestId('snack-countdown')).toHaveTextContent('14:55');
    });

    await user.click(within(dialog).getByRole('button', { name: 'Minimize' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Snack · 14:55/ })).toBeInTheDocument();
    expect(
      within(screen.getByRole('button', { name: /Snack break/ })).getByText('(in progress)'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Snack · 14:55/ }));
    const reopenedDialog = screen.getByRole('dialog');

    await user.click(within(reopenedDialog).getByRole('button', { name: 'Stop' }));

    await waitFor(() => {
      expect(sessionService.stopSnackBreak).toHaveBeenCalledWith(TODAY, 'sb-1', {
        delayReason: 'Snack break delay',
      });
    });

    expect(screen.getByText('Snack break completed.')).toBeInTheDocument();
    expect(within(reopenedDialog).getByText('10:00 – 10:12')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start snack' })).toBeInTheDocument();
  });

  it('should record generated time off when stopping snack break over allowance and allow editing and deleting snack breaks', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(localHHMMToIso(TODAY, '10:00')));
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:30'),
        snackBreaks: [
          {
            id: 'sb-1',
            workSessionId: 'session-1',
            period: 'MORNING',
            startTime: localHHMMToIso(TODAY, '10:00'),
            endTime: null,
          },
        ],
      }),
    );
    vi.mocked(sessionService.stopSnackBreak).mockResolvedValue({
      snackBreak: {
        id: 'sb-1',
        workSessionId: 'session-1',
        period: 'MORNING',
        startTime: localHHMMToIso(TODAY, '10:00'),
        endTime: localHHMMToIso(TODAY, '10:20'),
      },
      generatedTimeOff: {
        id: 'to-snack-1',
        workSessionId: 'session-1',
        snackBreakEntryId: 'sb-1',
        startTime: localHHMMToIso(TODAY, '10:15'),
        endTime: localHHMMToIso(TODAY, '10:20'),
        reason: 'Snack break delay',
      },
    });
    vi.mocked(sessionService.updateSnackBreak).mockResolvedValue({
      snackBreak: {
        id: 'sb-1',
        workSessionId: 'session-1',
        period: 'MORNING',
        startTime: localHHMMToIso(TODAY, '10:00'),
        endTime: localHHMMToIso(TODAY, '10:14'),
      },
      generatedTimeOff: null,
    });
    vi.mocked(sessionService.removeSnackBreak).mockResolvedValue(undefined);

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Snack · 15:00/ })).toBeInTheDocument();
    });

    act(() => {
      vi.advanceTimersByTime(16 * 60 * 1000);
    });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Snack · -01:00/ })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Snack · -01:00/ }));
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText('Exceeding allowance — overtime will be recorded as time off'),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Stop' }));

    await waitFor(() => {
      expect(screen.getByText('Snack break completed. 5m recorded as time off.')).toBeInTheDocument();
    });
    expect(screen.getByText('1 entry · 5m')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Edit Morning snack break' }));
    const endHourInput = within(dialog).getByLabelText(/^End time/, { selector: 'input' });
    const endMinuteInput = within(dialog).getByLabelText('Minutes (End time)');
    await user.clear(endHourInput);
    await user.clear(endMinuteInput);
    await user.type(endHourInput, '1014');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(sessionService.updateSnackBreak).toHaveBeenCalledWith('sb-1', {
        startTime: localHHMMToIso(TODAY, '10:00'),
        endTime: localHHMMToIso(TODAY, '10:14'),
        delayReason: 'Snack break delay',
      });
    });
    expect(screen.getByText('Snack break updated.')).toBeInTheDocument();
    expect(screen.getByText('No time off recorded')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Delete Morning snack break' }));
    await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(sessionService.removeSnackBreak).toHaveBeenCalledWith('sb-1');
    });
    expect(screen.getByText('Snack break removed.')).toBeInTheDocument();
    expect(within(dialog).queryByText('Recorded today')).not.toBeInTheDocument();
  });

  it('should show floating notification when morning snack break is already used and persist manually selected date across reload', async () => {
    const user = userEvent.setup();
    const savedPastDate = '2026-12-01';
    window.localStorage.setItem('ttw_selected_work_date', savedPastDate);

    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        workDate: savedPastDate,
        startTime: localHHMMToIso(savedPastDate, '08:30'),
        snackBreaks: [
          {
            id: 'sb-morning',
            workSessionId: 'session-1',
            period: 'MORNING',
            startTime: localHHMMToIso(savedPastDate, '10:00'),
            endTime: localHHMMToIso(savedPastDate, '10:15'),
          },
        ],
      }),
    );

    renderDashboard();

    await waitFor(() => {
      expect(sessionService.getByDate).toHaveBeenCalledWith(savedPastDate);
    });

    await user.click(screen.getByRole('button', { name: 'Unlock day for editing' }));
    await user.click(screen.getByRole('button', { name: 'Start snack' }));

    expect(
      screen.getAllByText(
        'Morning snack break already recorded. Next snack break is only available in the afternoon.',
      ).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it('should render auto-end banner for a prior day, confirm it, and not re-reconcile on date switch', async () => {
    const user = userEvent.setup();
    const priorDate = '2026-12-10';
    const priorSession = makeSession({
      id: 'session-prior',
      workDate: priorDate,
      startTime: localHHMMToIso(priorDate, '08:30'),
      lunchTime: localHHMMToIso(priorDate, '12:00'),
      returnTime: localHHMMToIso(priorDate, '13:00'),
      endTime: localHHMMToIso(priorDate, '17:35'),
      autoEnded: true,
      autoEndConfirmedAt: null,
    });

    vi.mocked(sessionService.reconcileAutoEnd).mockResolvedValue({
      pendingConfirmations: [priorSession],
    });
    vi.mocked(sessionService.confirmAutoEnd).mockResolvedValue({
      ...priorSession,
      autoEndConfirmedAt: '2026-12-14T09:00:00.000Z',
    });

    renderDashboard();

    await waitFor(() => {
      expect(
        screen.getByText('End time automatically recorded on 10/12/2026 at 17:35.'),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(sessionService.confirmAutoEnd).toHaveBeenCalledWith(priorDate);
    });

    expect(
      screen.queryByText('End time automatically recorded on 10/12/2026 at 17:35.'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('End time confirmed.')).toBeInTheDocument();
    expect(sessionService.reconcileAutoEnd).toHaveBeenCalledTimes(1);
  });

  it('should not render auto-end banner when pendingConfirmations is empty', async () => {
    renderDashboard();

    await waitFor(() => {
      expect(sessionService.reconcileAutoEnd).toHaveBeenCalledTimes(1);
    });

    expect(
      screen.queryByRole('region', { name: 'Pending automatic end time confirmations' }),
    ).not.toBeInTheDocument();
  });

  it('should edit an auto-ended prior day directly from the banner while viewing today, validate end > return, save, and refresh balance', async () => {
    const user = userEvent.setup();
    const priorDate = '2026-12-10';
    const priorSession = makeSession({
      id: 'session-prior',
      workDate: priorDate,
      startTime: localHHMMToIso(priorDate, '08:30'),
      lunchTime: localHHMMToIso(priorDate, '12:00'),
      returnTime: localHHMMToIso(priorDate, '13:00'),
      endTime: localHHMMToIso(priorDate, '17:35'),
      autoEnded: true,
      autoEndConfirmedAt: null,
    });

    vi.mocked(sessionService.reconcileAutoEnd).mockResolvedValue({
      pendingConfirmations: [priorSession],
    });
    vi.mocked(sessionService.upsertByDate).mockResolvedValue({
      ...priorSession,
      endTime: localHHMMToIso(priorDate, '18:00'),
      autoEnded: false,
    });

    renderDashboard();

    await waitFor(() => {
      expect(
        screen.getByText('End time automatically recorded on 10/12/2026 at 17:35.'),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Edit' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Adjust End Time — 10/12/2026')).toBeInTheDocument();
    expect(within(dialog).getByText('Return recorded at 13:00')).toBeInTheDocument();

    const hourInput = within(dialog).getByLabelText(/^End time/, { selector: 'input' });
    const minuteInput = within(dialog).getByLabelText('Minutes (End time)');

    await user.clear(hourInput);
    await user.clear(minuteInput);
    await user.type(hourInput, '1230');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(
      within(dialog).getByText('End time must be later than return time.'),
    ).toBeInTheDocument();
    expect(sessionService.upsertByDate).not.toHaveBeenCalled();

    await user.clear(hourInput);
    await user.clear(minuteInput);
    await user.type(hourInput, '1800');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(sessionService.upsertByDate).toHaveBeenCalledWith(priorDate, {
        endTime: localHHMMToIso(priorDate, '18:00'),
      });
    });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.queryByText('End time automatically recorded on 10/12/2026 at 17:35.'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('End time updated.')).toBeInTheDocument();
    expect(sessionService.getBalance).toHaveBeenCalledTimes(2);
  });

  it('should send activity beacon on pagehide when 3 events exist without end and skip when end is set', async () => {
    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:30'),
        lunchTime: localHHMMToIso(TODAY, '12:00'),
        returnTime: localHHMMToIso(TODAY, '13:00'),
        endTime: null,
      }),
    );

    const { unmount } = renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('13:00')).toBeInTheDocument();
      expect(sessionService.reconcileAutoEnd).toHaveBeenCalled();
    });

    await act(async () => {});

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });

    expect(sessionService.recordActivityBeacon).toHaveBeenCalledWith(TODAY);

    unmount();
    vi.clearAllMocks();

    vi.mocked(scheduleService.getSchedule).mockResolvedValue(DEFAULT_SCHEDULE);
    vi.mocked(sessionService.getBalance).mockResolvedValue(makeBalance());
    vi.mocked(sessionService.reconcileAutoEnd).mockResolvedValue({ pendingConfirmations: [] });
    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:30'),
        lunchTime: localHHMMToIso(TODAY, '12:00'),
        returnTime: localHHMMToIso(TODAY, '13:00'),
        endTime: localHHMMToIso(TODAY, '17:30'),
      }),
    );

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('17:30')).toBeInTheDocument();
    });

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });

    expect(sessionService.recordActivityBeacon).not.toHaveBeenCalled();
  });

  it('should record scheduled start, lunch, calculated return, and end while enforcing timeline order and disabling recorded steps', async () => {
    const user = userEvent.setup();
    vi.mocked(scheduleService.getSchedule).mockResolvedValue({
      ...DEFAULT_SCHEDULE,
      expectedStartTime: '08:00',
      expectedLunchStart: '12:00',
      expectedLunchEnd: '13:00',
      expectedEndTime: '18:00',
      minLunchMinutes: 60,
    });
    vi.mocked(sessionService.getByDate).mockResolvedValue(makeSession());
    vi.mocked(sessionService.upsertByDate)
      .mockResolvedValueOnce(
        makeSession({
          startTime: localHHMMToIso(TODAY, '08:00'),
        }),
      )
      .mockResolvedValueOnce(
        makeSession({
          startTime: localHHMMToIso(TODAY, '08:00'),
          lunchTime: localHHMMToIso(TODAY, '12:00'),
        }),
      );

    renderDashboard();

    await waitFor(() => {
      expect(
        screen.getAllByRole('button', { name: 'Record scheduled Start (08:00)' }),
      ).toHaveLength(2);
    });

    const timerCard = screen.getByText('Live Timer & Quick Punch').closest('div')?.parentElement as HTMLElement;
    const timelineCard = screen.getByText('Day Timeline').closest('div')?.parentElement as HTMLElement;

    expect(
      within(timerCard).getByRole('button', { name: 'Record scheduled Start (08:00)' }),
    ).toBeEnabled();
    expect(
      within(timelineCard).getByRole('button', { name: 'Record scheduled Start (08:00)' }),
    ).toBeEnabled();

    expect(
      within(timelineCard).getAllByRole('button', { name: 'Record Start before recording Lunch.' }),
    ).toHaveLength(2);
    for (const button of within(timelineCard).getAllByRole('button', { name: 'Record Start before recording Lunch.' }))
      expect(button).toBeDisabled();

    expect(
      within(timelineCard).getAllByRole('button', { name: 'Record Start before recording Return.' }),
    ).toHaveLength(2);
    for (const button of within(timelineCard).getAllByRole('button', { name: 'Record Start before recording Return.' }))
      expect(button).toBeDisabled();

    expect(
      within(timelineCard).getAllByRole('button', { name: 'Record Start before recording End.' }),
    ).toHaveLength(2);
    for (const button of within(timelineCard).getAllByRole('button', { name: 'Record Start before recording End.' }))
      expect(button).toBeDisabled();

    await user.click(
      within(timelineCard).getByRole('button', { name: 'Record scheduled Start (08:00)' }),
    );

    await waitFor(() => {
      expect(sessionService.upsertByDate).toHaveBeenCalledWith(TODAY, {
        startTime: localHHMMToIso(TODAY, '08:00'),
      });
    });

    expect(
      within(timelineCard).getByRole('button', {
        name: 'Start is already recorded. Clear it to use the scheduled time again.',
      }),
    ).toBeDisabled();
    expect(
      within(timerCard).getByRole('button', { name: 'Record scheduled Lunch (12:00)' }),
    ).toBeEnabled();
    expect(
      within(timelineCard).getByRole('button', { name: 'Record scheduled Lunch (12:00)' }),
    ).toBeEnabled();
    expect(
      within(timelineCard).getAllByRole('button', { name: 'Record Lunch before recording Return.' }),
    ).toHaveLength(2);
    for (const button of within(timelineCard).getAllByRole('button', { name: 'Record Lunch before recording Return.' }))
      expect(button).toBeDisabled();

    await user.click(
      within(timerCard).getByRole('button', { name: 'Record scheduled Lunch (12:00)' }),
    );

    await waitFor(() => {
      expect(sessionService.upsertByDate).toHaveBeenCalledWith(TODAY, {
        lunchTime: localHHMMToIso(TODAY, '12:00'),
      });
    });
  });

  it('should compute scheduled return using configured lunch duration and record fixed expected end time', async () => {
    const user = userEvent.setup();
    vi.mocked(scheduleService.getSchedule).mockResolvedValue({
      ...DEFAULT_SCHEDULE,
      expectedStartTime: '08:00',
      expectedLunchStart: '12:00',
      expectedLunchEnd: '13:00',
      expectedEndTime: '18:00',
      minLunchMinutes: 60,
    });
    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:00'),
        lunchTime: localHHMMToIso(TODAY, '12:31'),
      }),
    );
    vi.mocked(sessionService.upsertByDate)
      .mockResolvedValueOnce(
        makeSession({
          startTime: localHHMMToIso(TODAY, '08:00'),
          lunchTime: localHHMMToIso(TODAY, '12:31'),
          returnTime: localHHMMToIso(TODAY, '13:31'),
        }),
      )
      .mockResolvedValueOnce(
        makeSession({
          startTime: localHHMMToIso(TODAY, '08:00'),
          lunchTime: localHHMMToIso(TODAY, '12:31'),
          returnTime: localHHMMToIso(TODAY, '13:31'),
          endTime: localHHMMToIso(TODAY, '18:00'),
        }),
      );

    renderDashboard();

    await waitFor(() => {
      expect(
        screen.getAllByRole('button', { name: 'Record scheduled Return (13:31)' }),
      ).toHaveLength(2);
    });

    const timerCard = screen.getByText('Live Timer & Quick Punch').closest('div')?.parentElement as HTMLElement;
    const timelineCard = screen.getByText('Day Timeline').closest('div')?.parentElement as HTMLElement;

    await user.click(
      within(timerCard).getByRole('button', { name: 'Record scheduled Return (13:31)' }),
    );

    await waitFor(() => {
      expect(sessionService.upsertByDate).toHaveBeenCalledWith(TODAY, {
        returnTime: localHHMMToIso(TODAY, '13:31'),
      });
    });

    await waitFor(() => {
      expect(
        within(timelineCard).getByRole('button', { name: 'Record scheduled End (18:00)' }),
      ).toBeEnabled();
    });

    await user.click(
      within(timelineCard).getByRole('button', { name: 'Record scheduled End (18:00)' }),
    );

    await waitFor(() => {
      expect(sessionService.upsertByDate).toHaveBeenCalledWith(TODAY, {
        endTime: localHHMMToIso(TODAY, '18:00'),
      });
    });

    expect(
      within(timelineCard).getByRole('button', {
        name: 'End is already recorded. Clear it to use the scheduled time again.',
      }),
    ).toBeDisabled();
  });

  it('should re-enable scheduled button after clearing a recorded step', async () => {
    const user = userEvent.setup();
    vi.mocked(scheduleService.getSchedule).mockResolvedValue({
      ...DEFAULT_SCHEDULE,
      expectedStartTime: '08:00',
    });
    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:00'),
      }),
    );
    vi.mocked(sessionService.clearEventCascade).mockResolvedValue(makeSession());

    renderDashboard();

    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: 'Start is already recorded. Clear it to use the scheduled time again.',
        }),
      ).toBeDisabled();
    });

    await user.click(screen.getByRole('button', { name: 'Clear Start' }));

    await waitFor(() => {
      expect(sessionService.clearEventCascade).toHaveBeenCalledWith(TODAY, 'start');
    });

    expect(
      screen.getAllByRole('button', { name: 'Record scheduled Start (08:00)' }),
    ).toHaveLength(2);
  });

  it('should require confirmation when clearing Start would remove a morning snack break', async () => {
    const user = userEvent.setup();
    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:00'),
        snackBreaks: [
          {
            id: 'snack-morning',
            workSessionId: 'session-1',
            period: 'MORNING',
            startTime: localHHMMToIso(TODAY, '10:00'),
            endTime: localHHMMToIso(TODAY, '10:15'),
          },
        ],
      }),
    );
    vi.mocked(sessionService.clearEventCascade).mockResolvedValue(makeSession());

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Clear Start' })).toBeEnabled();
    });

    await user.click(screen.getByRole('button', { name: 'Clear Start' }));

    const confirmDialog = screen.getByRole('dialog');
    expect(within(confirmDialog).getByText(/will also delete snack break entries/i)).toBeInTheDocument();
    expect(sessionService.clearEventCascade).not.toHaveBeenCalled();

    await user.click(within(confirmDialog).getByRole('button', { name: 'Clear timers' }));

    await waitFor(() => {
      expect(sessionService.clearEventCascade).toHaveBeenCalledWith(TODAY, 'start');
    });
  });

  it('should list linked time off and snack breaks when clearing Return cascades afternoon snacks', async () => {
    const user = userEvent.setup();
    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        startTime: localHHMMToIso(TODAY, '08:00'),
        lunchTime: localHHMMToIso(TODAY, '12:00'),
        returnTime: localHHMMToIso(TODAY, '13:00'),
        snackBreaks: [
          {
            id: 'snack-afternoon',
            workSessionId: 'session-1',
            period: 'AFTERNOON',
            startTime: localHHMMToIso(TODAY, '15:00'),
            endTime: localHHMMToIso(TODAY, '15:25'),
          },
        ],
        timeOffs: [
          {
            id: 'timeoff-snack',
            workSessionId: 'session-1',
            startTime: localHHMMToIso(TODAY, '15:15'),
            endTime: localHHMMToIso(TODAY, '15:25'),
            reason: 'Snack break over allowance',
            snackBreakEntryId: 'snack-afternoon',
          },
        ],
      }),
    );

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Clear Return' })).toBeEnabled();
    });

    await user.click(screen.getByRole('button', { name: 'Clear Return' }));

    const confirmDialog = screen.getByRole('dialog');
    expect(
      within(confirmDialog).getByText(/will also delete Time Off entries and snack break entries/i),
    ).toBeInTheDocument();
  });

  it('should explain that End must be cleared when Start is empty and End is already recorded', async () => {
    vi.mocked(scheduleService.getSchedule).mockResolvedValue({
      ...DEFAULT_SCHEDULE,
      expectedStartTime: '08:00',
      expectedEndTime: '17:00',
    });
    vi.mocked(sessionService.getByDate).mockResolvedValue(
      makeSession({
        endTime: localHHMMToIso(TODAY, '17:00'),
      }),
    );

    renderDashboard();

    await waitFor(() => {
      const clearEndButtons = screen.getAllByRole('button', {
        name: 'Clear End before recording Start.',
      });
      expect(clearEndButtons).toHaveLength(2);

      for (const button of clearEndButtons)
        expect(button).toBeDisabled();
    });

    expect(
      screen.queryByRole('button', { name: 'Record  before recording Start.' }),
    ).not.toBeInTheDocument();
  });

  it('should show read-only tooltips on locked dates and saving tooltips while submitting', async () => {
    const user = userEvent.setup();
    vi.mocked(scheduleService.getSchedule).mockResolvedValue({
      ...DEFAULT_SCHEDULE,
      expectedStartTime: '08:00',
    });
    vi.mocked(sessionService.getByDate).mockResolvedValue(makeSession());
    localStorage.setItem('ttw_selected_work_date', '2026-10-15');

    try {
      renderDashboard();

      await waitFor(() => {
        const lockedButtons = screen.getAllByRole('button', {
          name: 'This date is read-only. Unlock it to record entries.',
        });
        expect(lockedButtons).toHaveLength(9);

        for (const button of lockedButtons)
          expect(button).toBeDisabled();
      });

      let resolveSave: ((value: WorkSessionDto) => void) | undefined;
      vi.mocked(sessionService.upsertByDate).mockImplementation(
        () =>
          new Promise<WorkSessionDto>(resolve => {
            resolveSave = resolve;
          }),
      );

      await user.click(screen.getByRole('button', { name: 'Unlock day for editing' }));

      await waitFor(() => {
        expect(
          screen.getAllByRole('button', { name: 'Record scheduled Start (08:00)' }),
        ).toHaveLength(2);
      });

      const timerCard = screen.getByText('Live Timer & Quick Punch').closest('div')?.parentElement as HTMLElement;
      await user.click(
        within(timerCard).getByRole('button', { name: 'Record scheduled Start (08:00)' }),
      );

      await waitFor(() => {
        const savingButtons = screen.getAllByRole('button', { name: 'Saving time entry...' });
        expect(savingButtons).toHaveLength(9);

        for (const button of savingButtons)
          expect(button).toBeDisabled();
      });

      const primaryPunch = within(timerCard).getByRole('button', { name: /Record Start/ });
      expect(primaryPunch).toHaveAttribute('aria-busy', 'true');
      expect(primaryPunch.querySelector('svg.lucide-play')).not.toBeInTheDocument();

      resolveSave?.(makeSession({ startTime: localHHMMToIso('2026-10-15', '08:00') }));

      await waitFor(() => {
        expect(
          screen.getByRole('button', {
            name: 'Start is already recorded. Clear it to use the scheduled time again.',
          }),
        ).toBeDisabled();
      });
    } finally {
      localStorage.removeItem('ttw_selected_work_date');
    }
  });
});
