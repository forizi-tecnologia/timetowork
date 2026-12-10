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
  expectedStartTime: '08:30',
  expectedLunchStart: '13:00',
  expectedLunchEnd: '14:00',
  expectedEndTime: '17:30',
  expectedDailyMinutes: 480,
  minLunchMinutes: 60,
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

  it('should render non-editable timezone select, weekdays starting Sunday, and no Schedule type select', async () => {
    renderSchedulePage();

    const timezoneSelect = await screen.findByLabelText(/Timezone/);
    expect(timezoneSelect.tagName).toBe('SELECT');
    expect(screen.queryByLabelText(/Schedule type/)).not.toBeInTheDocument();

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
  });

  it('should load and save minimum overtime and minimum owed thresholds', async () => {
    const user = userEvent.setup();
    renderSchedulePage();

    const overtimeInput = (await screen.findByLabelText(
      /Minimum for overtime/,
    )) as HTMLInputElement;
    const owedInput = screen.getByLabelText(/Minimum for hours owed/) as HTMLInputElement;

    expect(overtimeInput.value).toBe('12');
    expect(owedInput.value).toBe('12');

    await user.clear(overtimeInput);
    await user.type(overtimeInput, '15');
    await user.clear(owedInput);
    await user.type(owedInput, '10');
    await user.click(screen.getByRole('button', { name: 'Save work schedule' }));

    await waitFor(() => {
      expect(scheduleService.updateSchedule).toHaveBeenCalledWith(
        expect.objectContaining({
          scheduleType: 'SPLIT',
          minOvertimeMinutes: 15,
          minOwedMinutes: 10,
        }),
      );
    });
  });

  it('should render localized Portuguese (pt-BR) labels and Sunday-first weekdays', async () => {
    storage.setItem(LOCALE_STORAGE_KEY, 'pt-BR');
    renderSchedulePage();

    expect(await screen.findByRole('heading', { name: 'Jornada de Trabalho' })).toBeInTheDocument();
    expect(screen.getByText('Preferências de Exibição')).toBeInTheDocument();
    expect(screen.getByText('Configuração da Jornada')).toBeInTheDocument();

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
    expect(screen.getByRole('button', { name: 'Salvar jornada de trabalho' })).toBeInTheDocument();
  });
});
