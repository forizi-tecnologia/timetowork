import { afterEach, describe, expect, it, vi } from 'vitest';
import { enUS } from '@/locales/en-US';
import { ptBR } from '@/locales/pt-BR';
import type { MonthlyReportDto } from '@/types/work';
import {
  downloadHtmlReport,
  escapeHtml,
  generateMonthlyHtmlReport,
  safeJsonSerialize,
} from '../htmlReportGenerator';
import {
  formatDayBalance,
  formatMonthTitle,
  formatSignedBalance,
  getDailyAverageMinutes,
  shiftYearMonth,
} from '../reportFormatting';

function makeSampleReport(overrides: Partial<MonthlyReportDto> = {}): MonthlyReportDto {
  return {
    month: '2026-12',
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
      completedDays: 2,
      recordedDays: 3,
      totalMorningMinutes: 540,
      totalLunchMinutes: 120,
      totalAfternoonMinutes: 465,
      totalTimeOffMinutes: 30,
      totalWorkedMinutes: 1005,
      totalExpectedMinutes: 960,
      netMinutes: 45,
      extraMinutes: 45,
      owedMinutes: 0,
    },
    days: [
      {
        workDate: '2026-12-01',
        startTime: '2026-12-01T11:30:00.000Z',
        lunchTime: '2026-12-01T15:30:00.000Z',
        returnTime: '2026-12-01T16:30:00.000Z',
        endTime: '2026-12-01T21:15:00.000Z',
        notes: 'Sprint planning and code review',
        timeOffs: [
          {
            id: 'to-1',
            workSessionId: 'ws-1',
            startTime: '2026-12-01T18:00:00.000Z',
            endTime: '2026-12-01T18:30:00.000Z',
            reason: 'Dentist appointment',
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
        workDate: '2026-12-05',
        startTime: '2026-12-05T12:00:00.000Z',
        lunchTime: '2026-12-05T16:00:00.000Z',
        returnTime: '2026-12-05T17:00:00.000Z',
        endTime: '2026-12-05T17:30:00.000Z',
        notes: null,
        timeOffs: [],
        morningMinutes: 240,
        lunchMinutes: 60,
        afternoonMinutes: 30,
        timeOffMinutes: 0,
        workedMinutes: 270,
        expectedMinutes: 0,
        varianceMinutes: 270,
        extraMinutes: 270,
        owedMinutes: 0,
        completed: true,
        isWorkingDay: false,
      },
      {
        workDate: '2026-12-07',
        startTime: '2026-12-07T11:30:00.000Z',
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

describe('reportFormatting', () => {
  it('should shift year-month across year boundaries', () => {
    expect(shiftYearMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftYearMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftYearMonth('2026-06', 1)).toBe('2026-07');
  });

  it('should format month titles, signed balance, day balance, and daily average', () => {
    expect(formatMonthTitle('2026-12', 'en-US')).toContain('2026');
    expect(formatSignedBalance(75)).toBe('+1h 15m');
    expect(formatSignedBalance(-45)).toBe('-45m');
    expect(formatSignedBalance(0)).toBe('0m');

    const report = makeSampleReport();
    expect(formatDayBalance(report.days[0])).toEqual({ text: '+15m', tone: 'positive' });
    expect(formatDayBalance(report.days[2])).toEqual({ text: '--', tone: 'muted' });
    expect(getDailyAverageMinutes(report.summary)).toBe(503);
  });
});

describe('htmlReportGenerator', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should escape HTML special characters and prevent script tag injection in JSON', () => {
    expect(escapeHtml(`<script>alert("xss")</script> & 'test'`)).toBe(
      '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;test&#39;',
    );

    const serialized = safeJsonSerialize({ payload: '</script><img src=x onerror=alert(1)>' });
    expect(serialized).not.toContain('</script>');
    expect(serialized).toContain('\\u003c/script\\u003e');
  });

  it('should generate a self-contained HTML5 report in English with interactive controls and print styles', () => {
    const html = generateMonthlyHtmlReport(makeSampleReport(), {
      locale: 'en-US',
      timeFormat: '24h',
      userName: 'Alice Developer',
      labels: enUS.reports,
      generatedAt: new Date('2026-12-10T15:00:00.000Z'),
    });

    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('<html lang="en-US" data-theme="dark">');
    expect(html).toContain('Monthly Work Report');
    expect(html).toContain('Alice Developer');
    expect(html).toContain('@media print');
    expect(html).toContain('id="ttw-theme-btn"');
    expect(html).toContain('id="ttw-print-btn"');
    expect(html).toContain('id="ttw-search-input"');
    expect(html).toContain('data-filter="overtime"');
    expect(html).toContain('id="ttw-chart-list"');
    expect(html).toContain('id="ttw-report-data"');
    expect(html).toContain('Incomplete');
    expect(html).toContain('Off day');
    expect(html).toContain('+45m');
    expect(html).toContain('16h 45m');
    expect(html).not.toContain('http://cdn');
    expect(html).not.toContain('https://cdn');
  });

  it('should generate localized PT-BR HTML report and support 12h time formatting', () => {
    const html = generateMonthlyHtmlReport(makeSampleReport(), {
      locale: 'pt-BR',
      timeFormat: '12h',
      userName: 'João Silva',
      labels: ptBR.reports,
      generatedAt: new Date('2026-12-10T15:00:00.000Z'),
    });

    expect(html).toContain('<html lang="pt-BR" data-theme="dark">');
    expect(html).toContain('Relatório Mensal de Jornada');
    expect(html).toContain('João Silva');
    expect(html).toContain('Imprimir / Salvar PDF');
    expect(html).toContain('Incompleto');
    expect(html).toContain('Folga');
    expect(html).toMatch(/\b(?:AM|PM)\b/);
  });

  it('should escape XSS payloads inside userName, notes, and time-off reasons', () => {
    const xssPayload = '</script><script>alert("pwned")</script>';
    const report = makeSampleReport();
    report.days[0].notes = xssPayload;
    report.days[0].timeOffs[0].reason = '<img src=x onerror=alert(1)>';

    const html = generateMonthlyHtmlReport(report, {
      locale: 'en-US',
      timeFormat: '24h',
      userName: '<svg onload=alert(1)>',
      labels: enUS.reports,
    });

    expect(html).not.toContain('<script>alert("pwned")</script>');
    expect(html).not.toContain('<svg onload=alert(1)>');
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
    expect(html).toContain('&lt;svg onload=alert(1)&gt;');
    expect(html).toContain('\\u003c/script\\u003e\\u003cscript\\u003ealert(\\"pwned\\")\\u003c/script\\u003e');
  });

  it('should trigger browser download and revoke the object URL', () => {
    const createObjectUrlMock = vi.fn().mockReturnValue('blob:report-url');
    const revokeObjectUrlMock = vi.fn();
    vi.stubGlobal('URL', {
      createObjectURL: createObjectUrlMock,
      revokeObjectURL: revokeObjectUrlMock,
    });

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    downloadHtmlReport('timetowork-report-2026-12.html', '<!DOCTYPE html><html></html>');

    expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlMock).toHaveBeenCalledWith('blob:report-url');

    vi.unstubAllGlobals();
  });

  it('should compute cross-midnight time off duration using epoch minutes', () => {
    const report = makeSampleReport();
    report.days[0].timeOffs = [
      {
        id: 'to-midnight',
        workSessionId: 'ws-1',
        startTime: '2026-12-02T23:45:00.000Z',
        endTime: '2026-12-03T00:15:00.000Z',
        reason: 'Late support',
      },
    ];

    const html = generateMonthlyHtmlReport(report, {
      locale: 'en-US',
      timeFormat: '24h',
      userName: 'Dev User',
      labels: enUS.reports,
    });

    expect(html).toContain('"durationDisplay":"30m"');
  });

  it('should return 0m when time off timestamps are not strict ISO-8601 strings with offset', () => {
    const report = makeSampleReport();
    report.days[0].timeOffs = [
      {
        id: 'to-non-iso',
        workSessionId: 'ws-1',
        startTime: '2026-12-02 10:00',
        endTime: '2026-12-02 10:30',
        reason: 'Invalid format',
      },
    ];

    const html = generateMonthlyHtmlReport(report, {
      locale: 'en-US',
      timeFormat: '24h',
      userName: 'Dev User',
      labels: enUS.reports,
    });

    expect(html).toContain('"durationDisplay":"0m"');
  });
});
