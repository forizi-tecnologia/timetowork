import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import { LoadingProvider } from '@/contexts/LoadingContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { PreferencesProvider } from '@/contexts/PreferencesContext';
import { scheduleService } from '@/services/scheduleService';
import type { WorkScheduleDto } from '@/types/work';
import { SchedulePage } from '../SchedulePage';

vi.mock('@/services/scheduleService', () => ({
  scheduleService: {
    getSchedule: vi.fn(),
    updateSchedule: vi.fn(),
  },
}));

const INITIAL_SCHEDULE: WorkScheduleDto = {
  id: 'sched-1',
  timezone: 'America/Sao_Paulo',
  scheduleType: 'SPLIT',
  workingDays: [1, 2, 3, 4, 5],
  expectedStartTime: '09:00',
  expectedLunchStart: '13:00',
  expectedLunchEnd: '14:00',
  expectedEndTime: '18:00',
  expectedDailyMinutes: 480,
  minLunchMinutes: 60,
  snackBreakMode: 'TWO_PERIODS',
  snackBreakMinutes: 15,
  minOvertimeMinutes: 12,
  minOwedMinutes: 12,
};

function renderSchedulePage() {
  return render(
    <I18nProvider>
      <PreferencesProvider>
        <NotificationProvider>
          <LoadingProvider>
            <SchedulePage />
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

describe('SchedulePage', () => {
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
    vi.mocked(scheduleService.getSchedule).mockResolvedValue(INITIAL_SCHEDULE);
    vi.mocked(scheduleService.updateSchedule).mockResolvedValue(INITIAL_SCHEDULE);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should prioritize expected times, compute daily target automatically, and omit theme and manual daily minutes inputs', async () => {
    const user = userEvent.setup();
    renderSchedulePage();

    const timezoneSelect = await screen.findByLabelText(/Timezone/);
    expect(timezoneSelect.tagName).toBe('SELECT');
    expect(screen.queryByLabelText(/Schedule type/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Theme/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Expected daily minutes/)).not.toBeInTheDocument();

    expect(screen.getByText('Expected Workday & Rules')).toBeInTheDocument();
    expect(screen.getByText('Daily target: 8h (480 min)')).toBeInTheDocument();
    expect(screen.getByText('Working Days')).toBeInTheDocument();
    expect(screen.getByText('Format & Timezone')).toBeInTheDocument();
    expect(screen.getByText('Snack Break')).toBeInTheDocument();
    expect(screen.getByText('5 working days')).toBeInTheDocument();

    const weekdayButtons = screen.getAllByRole('button', {
      name: /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/,
    });
    expect(weekdayButtons.map(btn => btn.textContent)).toEqual([
      'Sun',
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
    ]);

    await user.click(screen.getByRole('button', { name: 'Sat' }));
    expect(screen.getByText('6 working days')).toBeInTheDocument();
  });

  it('should recalculate expectedDailyMinutes automatically when expected shift times change', async () => {
    const user = userEvent.setup();
    vi.mocked(scheduleService.updateSchedule).mockResolvedValue({
      ...INITIAL_SCHEDULE,
      expectedEndTime: '17:00',
      expectedDailyMinutes: 420,
    });

    renderSchedulePage();

    const endHourInput = (await screen.findByLabelText(/^End/, {
      selector: 'input',
    })) as HTMLInputElement;
    await user.clear(endHourInput);
    await user.type(endHourInput, '1700');

    expect(screen.getByText('Daily target: 7h (420 min)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Save work schedule' }));

    await waitFor(() => {
      expect(scheduleService.updateSchedule).toHaveBeenCalledWith(
        expect.objectContaining({
          expectedStartTime: '09:00',
          expectedLunchStart: '13:00',
          expectedLunchEnd: '14:00',
          expectedEndTime: '17:00',
          expectedDailyMinutes: 420,
        }),
      );
    });
  });

  it('should load and save tolerances and snack break configuration without cumulative daily chip', async () => {
    const user = userEvent.setup();
    vi.mocked(scheduleService.updateSchedule).mockResolvedValue({
      ...INITIAL_SCHEDULE,
      minOvertimeMinutes: 15,
      minOwedMinutes: 10,
      snackBreakMode: 'SINGLE_PERIOD',
      snackBreakMinutes: 20,
    });

    renderSchedulePage();

    const overtimeInput = (await screen.findByLabelText(
      /Overtime tolerance/,
    )) as HTMLInputElement;
    const owedInput = screen.getByLabelText(/Owed tolerance/) as HTMLInputElement;
    const twoPeriodsRadio = screen.getByRole('radio', {
      name: /2 periods \(Morning & Afternoon\)/,
    });
    const singlePeriodRadio = screen.getByRole('radio', {
      name: /1 period \(Full day\)/,
    });
    const snackMinutesInput = screen.getByLabelText(/Minutes per break/) as HTMLInputElement;

    expect(overtimeInput.value).toBe('12');
    expect(owedInput.value).toBe('12');
    expect(twoPeriodsRadio).toHaveAttribute('aria-checked', 'true');
    expect(snackMinutesInput.value).toBe('15');
    expect(screen.queryByText(/Daily total/i)).not.toBeInTheDocument();

    await user.clear(overtimeInput);
    await user.type(overtimeInput, '15');
    await user.clear(owedInput);
    await user.type(owedInput, '10');
    await user.click(singlePeriodRadio);
    await user.clear(snackMinutesInput);
    await user.type(snackMinutesInput, '20');
    await user.click(screen.getByRole('button', { name: 'Save work schedule' }));

    await waitFor(() => {
      expect(scheduleService.updateSchedule).toHaveBeenCalledWith(
        expect.objectContaining({
          scheduleType: 'SPLIT',
          expectedDailyMinutes: 480,
          minOvertimeMinutes: 15,
          minOwedMinutes: 10,
          snackBreakMode: 'SINGLE_PERIOD',
          snackBreakMinutes: 20,
        }),
      );
    });
  });

  it('should validate snack break minutes between 0 and 120 before saving', async () => {
    const user = userEvent.setup();
    renderSchedulePage();

    const snackMinutesInput = (await screen.findByLabelText(
      /Minutes per break/,
    )) as HTMLInputElement;

    await user.clear(snackMinutesInput);
    await user.type(snackMinutesInput, '125');
    await user.click(screen.getByRole('button', { name: 'Save work schedule' }));

    expect(scheduleService.updateSchedule).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter a whole number between 0 and 120.',
    );
    expect(screen.getByText('Invalid snack break minutes.')).toBeInTheDocument();
  });

  it('should reset form values back to the last loaded or saved schedule when clicking Cancel', async () => {
    const user = userEvent.setup();
    const updatedDto: WorkScheduleDto = {
      ...INITIAL_SCHEDULE,
      minLunchMinutes: 45,
      snackBreakMode: 'SINGLE_PERIOD',
      snackBreakMinutes: 25,
    };
    vi.mocked(scheduleService.updateSchedule).mockResolvedValue(updatedDto);

    renderSchedulePage();

    const minLunchInput = (await screen.findByLabelText(/Minimum lunch/)) as HTMLInputElement;
    const snackMinutesInput = screen.getByLabelText(/Minutes per break/) as HTMLInputElement;
    const twoPeriodsRadio = screen.getByRole('radio', {
      name: /2 periods \(Morning & Afternoon\)/,
    });
    const singlePeriodRadio = screen.getByRole('radio', {
      name: /1 period \(Full day\)/,
    });

    await user.clear(minLunchInput);
    await user.type(minLunchInput, '45');
    await user.click(singlePeriodRadio);
    await user.clear(snackMinutesInput);
    await user.type(snackMinutesInput, '25');
    await user.click(screen.getByRole('button', { name: 'Sun' }));
    expect(screen.getByText('6 working days')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(minLunchInput.value).toBe('60');
    expect(snackMinutesInput.value).toBe('15');
    expect(twoPeriodsRadio).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('5 working days')).toBeInTheDocument();

    await user.clear(minLunchInput);
    await user.type(minLunchInput, '45');
    await user.click(singlePeriodRadio);
    await user.clear(snackMinutesInput);
    await user.type(snackMinutesInput, '25');
    await user.click(screen.getByRole('button', { name: 'Save work schedule' }));

    await waitFor(() => {
      expect(scheduleService.updateSchedule).toHaveBeenCalledTimes(1);
    });

    await user.clear(snackMinutesInput);
    await user.type(snackMinutesInput, '40');
    await user.click(twoPeriodsRadio);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(minLunchInput.value).toBe('45');
    expect(snackMinutesInput.value).toBe('25');
    expect(singlePeriodRadio).toHaveAttribute('aria-checked', 'true');
  });

  it('should render localized Portuguese (pt-BR) labels and Sunday-first weekdays', async () => {
    storage.setItem(LOCALE_STORAGE_KEY, 'pt-BR');
    renderSchedulePage();

    expect(await screen.findByRole('heading', { name: 'Jornada de Trabalho' })).toBeInTheDocument();
    expect(screen.getByText('Horários Esperados e Regras')).toBeInTheDocument();
    expect(screen.getByText('Carga diária: 8h (480 min)')).toBeInTheDocument();
    expect(screen.getByText('Dias Úteis')).toBeInTheDocument();
    expect(screen.getByText('Formato e Fuso Horário')).toBeInTheDocument();
    expect(screen.getByText('Intervalo para Lanche')).toBeInTheDocument();
    expect(screen.getByText('5 dias úteis')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Tema/)).not.toBeInTheDocument();

    const weekdayButtons = screen.getAllByRole('button', {
      name: /^(Dom|Seg|Ter|Qua|Qui|Sex|Sáb)$/,
    });
    expect(weekdayButtons.map(btn => btn.textContent)).toEqual([
      'Dom',
      'Seg',
      'Ter',
      'Qua',
      'Qui',
      'Sex',
      'Sáb',
    ]);
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar jornada de trabalho' })).toBeInTheDocument();
  });
});
