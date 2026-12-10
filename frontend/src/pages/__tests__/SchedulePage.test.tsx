import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
    <PreferencesProvider>
      <NotificationProvider>
        <LoadingProvider>
          <SchedulePage />
        </LoadingProvider>
      </NotificationProvider>
    </PreferencesProvider>,
  );
}

describe('SchedulePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(scheduleService.getSchedule).mockResolvedValue(INITIAL_SCHEDULE);
    vi.mocked(scheduleService.updateSchedule).mockResolvedValue(INITIAL_SCHEDULE);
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
});
