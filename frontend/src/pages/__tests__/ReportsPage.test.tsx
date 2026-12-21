import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import { LoadingProvider } from '@/contexts/LoadingContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { PreferencesProvider } from '@/contexts/PreferencesContext';
import { AuthContext, type AuthContextValue } from '@/hooks/useAuth';
import { reportService } from '@/services/reportService';
import type { UserDto } from '@/types/auth';
import type { MonthlyReportDto } from '@/types/work';
import * as htmlReportGenerator from '@/utils/htmlReportGenerator';
import { getCurrentYearMonth, shiftYearMonth } from '@/utils/reportFormatting';
import { ReportsPage } from '../ReportsPage';

vi.mock('@/services/reportService', () => ({
  reportService: {
    getMonthlyReport: vi.fn(),
  },
}));

const CURRENT_MONTH = getCurrentYearMonth();

const SAMPLE_USER: UserDto = {
  id: 'user-1',
  email: 'dev@forizi.com.br',
  secondaryEmail: null,
  hasPassword: true,
  googleLinked: false,
  googleEmail: null,
  name: 'Dev User',
  rules: 0,
  createdAt: '2026-12-01T10:00:00.000Z',
  lastLoginAt: null,
};

function makeAuthValue(user: UserDto | null = SAMPLE_USER): AuthContextValue {
  return {
    user,
    loading: false,
    login: vi.fn(),
    loginWithGoogle: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    setAuthenticatedUser: vi.fn(),
    refreshUser: vi.fn(),
  };
}

function makeReport(overrides: Partial<MonthlyReportDto> = {}): MonthlyReportDto {
  return {
    month: CURRENT_MONTH,
    schedule: {
      timezone: 'America/Sao_Paulo',
      scheduleType: 'SPLIT',
      workingDays: [1, 2, 3, 4, 5],
      expectedDailyMinutes: 480,
      minLunchMinutes: 60,
      minOvertimeMinutes: 12,
      minOwedMinutes: 12,
    },
    summary: {
      completedDays: 1,
      recordedDays: 2,
      totalMorningMinutes: 240,
      totalLunchMinutes: 60,
      totalAfternoonMinutes: 255,
      totalTimeOffMinutes: 30,
      totalWorkedMinutes: 495,
      totalExpectedMinutes: 480,
      netMinutes: 15,
      extraMinutes: 15,
      owedMinutes: 0,
    },
    days: [
      {
        workDate: `${CURRENT_MONTH}-02`,
        startTime: `${CURRENT_MONTH}-02T11:30:00.000Z`,
        lunchTime: `${CURRENT_MONTH}-02T15:30:00.000Z`,
        returnTime: `${CURRENT_MONTH}-02T16:30:00.000Z`,
        endTime: `${CURRENT_MONTH}-02T21:15:00.000Z`,
        notes: 'Release prep',
        timeOffs: [
          {
            id: 'to-1',
            workSessionId: 'ws-1',
            startTime: `${CURRENT_MONTH}-02T18:00:00.000Z`,
            endTime: `${CURRENT_MONTH}-02T18:30:00.000Z`,
            reason: 'Medical exam',
          },
        ],
        morningMinutes: 240,
        lunchMinutes: 60,
        afternoonMinutes: 255,
        timeOffMinutes: 30,
        workedMinutes: 495,
        expectedMinutes: 480,
        varianceMinutes: 15,
        extraMinutes: 15,
        owedMinutes: 0,
        completed: true,
        isWorkingDay: true,
      },
      {
        workDate: `${CURRENT_MONTH}-03`,
        startTime: `${CURRENT_MONTH}-03T12:00:00.000Z`,
        lunchTime: null,
        returnTime: null,
        endTime: null,
        notes: null,
        timeOffs: [],
        morningMinutes: null,
        lunchMinutes: null,
        afternoonMinutes: null,
        timeOffMinutes: 0,
        workedMinutes: null,
        expectedMinutes: 480,
        varianceMinutes: null,
        extraMinutes: 0,
        owedMinutes: 0,
        completed: false,
        isWorkingDay: true,
      },
    ],
    ...overrides,
  };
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

function renderReportsPage() {
  return render(
    <I18nProvider>
      <PreferencesProvider>
        <NotificationProvider>
          <LoadingProvider>
            <AuthContext.Provider value={makeAuthValue(SAMPLE_USER)}>
              <MemoryRouter initialEntries={['/reports']}>
                <ReportsPage />
              </MemoryRouter>
            </AuthContext.Provider>
          </LoadingProvider>
        </NotificationProvider>
      </PreferencesProvider>
    </I18nProvider>,
  );
}

describe('ReportsPage', () => {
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
    vi.mocked(reportService.getMonthlyReport).mockResolvedValue(makeReport());
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('should load and display summary KPIs, daily table rows, totals row, and expandable details', async () => {
    const user = userEvent.setup();
    renderReportsPage();

    expect(await screen.findByText('1 day')).toBeInTheDocument();
    expect(screen.getAllByText('8h 15m').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('8h')).toBeInTheDocument();
    expect(screen.getAllByText('+15m').length).toBeGreaterThanOrEqual(2);

    const table = screen.getByRole('table');
    expect(within(table).getByText('Incomplete')).toBeInTheDocument();
    expect(within(table).getByText('Totals')).toBeInTheDocument();
    expect(screen.getAllByText('Totals')).toHaveLength(2);
    expect(screen.getAllByText('4h 15m').length).toBeGreaterThanOrEqual(2);

    expect(screen.queryByText('Release prep')).not.toBeInTheDocument();

    const detailsButton = within(table).getByRole('button', { name: /Show details/ });
    await user.click(detailsButton);

    expect(within(table).getByText('Release prep')).toBeInTheDocument();
    expect(within(table).getByText('Medical exam')).toBeInTheDocument();

    await user.click(within(table).getByRole('button', { name: /Hide details/ }));
    expect(within(table).queryByText('Release prep')).not.toBeInTheDocument();
  });

  it('should navigate between months and request the corresponding monthly report', async () => {
    const user = userEvent.setup();
    const prevMonth = shiftYearMonth(CURRENT_MONTH, -1);
    renderReportsPage();

    await screen.findByRole('table');
    expect(reportService.getMonthlyReport).toHaveBeenCalledWith(CURRENT_MONTH);

    await user.click(screen.getByRole('button', { name: 'Previous month' }));

    await waitFor(() => {
      expect(reportService.getMonthlyReport).toHaveBeenCalledWith(prevMonth);
    });

    await user.click(screen.getByRole('button', { name: 'Next month' }));

    await waitFor(() => {
      expect(reportService.getMonthlyReport).toHaveBeenLastCalledWith(CURRENT_MONTH);
    });
  });

  it('should generate and download the HTML report with entity-specific notification', async () => {
    const user = userEvent.setup();
    const downloadSpy = vi
      .spyOn(htmlReportGenerator, 'downloadHtmlReport')
      .mockImplementation(() => {});

    renderReportsPage();

    const exportButton = await screen.findByRole('button', { name: 'Generate HTML Report' });
    expect(exportButton).toBeEnabled();

    await user.click(exportButton);

    expect(downloadSpy).toHaveBeenCalledTimes(1);
    const [filename, htmlContent] = downloadSpy.mock.calls[0];
    expect(filename).toBe(`timetowork-report-${CURRENT_MONTH}.html`);
    expect(htmlContent).toContain('<!DOCTYPE html>');
    expect(htmlContent).toContain('Dev User');

    const notificationMessage = await screen.findByText('Report generated.');
    expect(notificationMessage).toBeInTheDocument();
    expect(screen.queryByText(/successfully/i)).not.toBeInTheDocument();
  });

  it('should show empty state with link to /tracking and disable HTML generation when no days exist', async () => {
    vi.mocked(reportService.getMonthlyReport).mockResolvedValue(
      makeReport({
        summary: {
          completedDays: 0,
          recordedDays: 0,
          totalMorningMinutes: 0,
          totalLunchMinutes: 0,
          totalAfternoonMinutes: 0,
          totalTimeOffMinutes: 0,
          totalWorkedMinutes: 0,
          totalExpectedMinutes: 0,
          netMinutes: 0,
          extraMinutes: 0,
          owedMinutes: 0,
        },
        days: [],
      }),
    );

    renderReportsPage();

    expect(await screen.findByText('No work records for this month')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Time Tracking' })).toHaveAttribute(
      'href',
      '/tracking',
    );
    expect(screen.getByRole('button', { name: 'Generate HTML Report' })).toBeDisabled();
  });

  it('should show an error notification when loading monthly report fails', async () => {
    vi.mocked(reportService.getMonthlyReport).mockRejectedValue(new Error('Network down'));
    renderReportsPage();

    expect(await screen.findByText('Unable to load monthly report.')).toBeInTheDocument();
    expect(screen.getByText('Network down')).toBeInTheDocument();
  });

  it('should render localized Portuguese (pt-BR) labels and notification', async () => {
    const user = userEvent.setup();
    storage.setItem(LOCALE_STORAGE_KEY, 'pt-BR');
    const downloadSpy = vi
      .spyOn(htmlReportGenerator, 'downloadHtmlReport')
      .mockImplementation(() => {});

    renderReportsPage();

    expect(
      await screen.findByRole('heading', { name: 'Relatórios de Trabalho' }),
    ).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText('Totais')).toBeInTheDocument();

    const exportButton = screen.getByRole('button', { name: 'Gerar Relatório HTML' });
    await user.click(exportButton);

    expect(downloadSpy).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Relatório gerado.')).toBeInTheDocument();
    expect(screen.queryByText(/com sucesso/i)).not.toBeInTheDocument();
  });
});
