import type { TimeFormat } from '@/hooks/usePreferences';
import { interpolate, type TranslationSchema } from '@/locales';
import type { SupportedLocale } from '@/types/auth';
import type { MonthlyReportDayDto, MonthlyReportDto, TimeOffEntryDto } from '@/types/work';
import {
  formatDayBalance,
  formatMonthTitle,
  formatOptionalDuration,
  formatSignedBalance,
  formatWorkDateParts,
  getDailyAverageMinutes,
  ZERO_DURATION_DISPLAY,
  type BalanceTone,
} from './reportFormatting';
import { formatDisplayTime, formatDuration, isoToLocalHHMM, toMinutes } from './timeTracking';

export interface HtmlReportOptions {
  locale: SupportedLocale;
  timeFormat: TimeFormat;
  userName?: string;
  labels: TranslationSchema['reports'];
  generatedAt?: Date;
}

interface EmbeddedTimeOffItem {
  startDisplay: string;
  endDisplay: string;
  durationDisplay: string;
  reason: string | null;
}

interface EmbeddedReportDay {
  workDate: string;
  shortDate: string;
  weekday: string;
  completed: boolean;
  isWorkingDay: boolean;
  startDisplay: string;
  lunchDisplay: string;
  returnDisplay: string;
  endDisplay: string;
  morningDisplay: string;
  lunchBreakDisplay: string;
  afternoonDisplay: string;
  timeOffDisplay: string;
  timeOffCount: number;
  hasTimeOff: boolean;
  workedDisplay: string;
  workedMinutes: number | null;
  expectedMinutes: number;
  expectedDisplay: string;
  balanceDisplay: string;
  balanceTone: BalanceTone;
  balanceSortValue: number | null;
  extraMinutes: number;
  owedMinutes: number;
  notes: string | null;
  timeOffs: EmbeddedTimeOffItem[];
  hasDetails: boolean;
  searchText: string;
}

interface EmbeddedReportData {
  month: string;
  days: EmbeddedReportDay[];
  labels: {
    incompleteBadge: string;
    nonWorkingBadge: string;
    notesLabel: string;
    timeOffsLabel: string;
    noReasonLabel: string;
    detailsLabel: string;
    themeDark: string;
    themeLight: string;
    noMatchingRows: string;
    chartWorkedLegend: string;
    chartExpectedLegend: string;
  };
}

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"'`]/g, char => HTML_ESCAPE_MAP[char] ?? char);
}

export function safeJsonSerialize(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function formatTimeOffEntry(
  entry: TimeOffEntryDto,
  timeFormat: TimeFormat,
): EmbeddedTimeOffItem {
  const startHHMM = isoToLocalHHMM(entry.startTime);
  const endHHMM = isoToLocalHHMM(entry.endTime);
  const startMin = startHHMM ? toMinutes(startHHMM) : -1;
  const endMin = endHHMM ? toMinutes(endHHMM) : -1;
  const durationMinutes =
    startMin !== -1 && endMin !== -1 && endMin > startMin ? endMin - startMin : 0;

  return {
    startDisplay: formatDisplayTime(startHHMM, timeFormat),
    endDisplay: formatDisplayTime(endHHMM, timeFormat),
    durationDisplay: formatDuration(durationMinutes),
    reason: entry.reason?.trim() ? entry.reason.trim() : null,
  };
}

function mapDayForReport(
  day: MonthlyReportDayDto,
  locale: SupportedLocale,
  timeFormat: TimeFormat,
): EmbeddedReportDay {
  const dateParts = formatWorkDateParts(day.workDate, locale);
  const balance = formatDayBalance(day);
  const formattedTimeOffs = day.timeOffs.map(entry => formatTimeOffEntry(entry, timeFormat));
  const trimmedNotes = day.notes?.trim() ? day.notes.trim() : null;

  const balanceSortValue =
    !day.completed || day.workedMinutes === null
      ? null
      : day.extraMinutes > 0
        ? day.extraMinutes
        : day.owedMinutes > 0
          ? -day.owedMinutes
          : 0;

  const searchTokens = [
    day.workDate,
    dateParts.shortDate,
    dateParts.weekday,
    trimmedNotes ?? '',
    ...formattedTimeOffs.map(item => item.reason ?? ''),
  ];

  return {
    workDate: day.workDate,
    shortDate: dateParts.shortDate,
    weekday: dateParts.weekday,
    completed: day.completed,
    isWorkingDay: day.isWorkingDay,
    startDisplay: formatDisplayTime(isoToLocalHHMM(day.startTime), timeFormat),
    lunchDisplay: formatDisplayTime(isoToLocalHHMM(day.lunchTime), timeFormat),
    returnDisplay: formatDisplayTime(isoToLocalHHMM(day.returnTime), timeFormat),
    endDisplay: formatDisplayTime(isoToLocalHHMM(day.endTime), timeFormat),
    morningDisplay: formatOptionalDuration(day.morningMinutes),
    lunchBreakDisplay: formatOptionalDuration(day.lunchMinutes),
    afternoonDisplay: formatOptionalDuration(day.afternoonMinutes),
    timeOffDisplay:
      day.timeOffMinutes > 0 ? formatDuration(day.timeOffMinutes) : ZERO_DURATION_DISPLAY,
    timeOffCount: formattedTimeOffs.length,
    hasTimeOff: day.timeOffMinutes > 0,
    workedDisplay: formatOptionalDuration(day.workedMinutes),
    workedMinutes: day.workedMinutes,
    expectedMinutes: day.expectedMinutes,
    expectedDisplay: formatDuration(day.expectedMinutes),
    balanceDisplay: balance.text,
    balanceTone: balance.tone,
    balanceSortValue,
    extraMinutes: day.extraMinutes,
    owedMinutes: day.owedMinutes,
    notes: trimmedNotes,
    timeOffs: formattedTimeOffs,
    hasDetails: Boolean(trimmedNotes) || formattedTimeOffs.length > 0,
    searchText: searchTokens.join(' ').toLowerCase(),
  };
}

function formatGeneratedTimestamp(date: Date, locale: SupportedLocale, timeFormat: TimeFormat): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    hour12: timeFormat === '12h',
  }).format(date);
}

function renderInitialTableRows(days: EmbeddedReportDay[], labels: TranslationSchema['reports']): string {
  if (days.length === 0)
    return `<tr><td colspan="11" class="empty-cell">${escapeHtml(labels.htmlReport.noMatchingRows)}</td></tr>`;

  return days
    .map(day => {
      const badges: string[] = [];

      if (!day.completed)
        badges.push(`<span class="badge badge-warn">${escapeHtml(labels.row.incompleteBadge)}</span>`);

      if (!day.isWorkingDay)
        badges.push(`<span class="badge badge-muted">${escapeHtml(labels.row.nonWorkingBadge)}</span>`);

      if (day.hasDetails)
        badges.push(`<span class="badge badge-info">${escapeHtml(labels.row.detailsLabel)}</span>`);

      const balanceClass =
        day.balanceTone === 'positive'
          ? 'tone-positive'
          : day.balanceTone === 'negative'
            ? 'tone-negative'
            : day.balanceTone === 'muted'
              ? 'tone-muted'
              : 'tone-neutral';

      const rowClass = day.hasDetails ? 'data-row expandable' : 'data-row';

      return `<tr class="${rowClass}" data-work-date="${escapeHtml(day.workDate)}">
        <td class="col-date">
          <div class="date-cell">
            <span class="date-main">${escapeHtml(day.shortDate)}</span>
            <span class="date-sub">${escapeHtml(day.weekday)}</span>
            ${badges.join('')}
          </div>
        </td>
        <td class="num">${escapeHtml(day.startDisplay)}</td>
        <td class="num">${escapeHtml(day.lunchDisplay)}</td>
        <td class="num">${escapeHtml(day.returnDisplay)}</td>
        <td class="num">${escapeHtml(day.endDisplay)}</td>
        <td class="num">${escapeHtml(day.morningDisplay)}</td>
        <td class="num">${escapeHtml(day.lunchBreakDisplay)}</td>
        <td class="num">${escapeHtml(day.afternoonDisplay)}</td>
        <td class="num ${day.hasTimeOff ? 'tone-neutral' : 'tone-muted'}">${escapeHtml(day.timeOffDisplay)}</td>
        <td class="num strong">${escapeHtml(day.workedDisplay)}</td>
        <td class="num strong ${balanceClass}">${escapeHtml(day.balanceDisplay)}</td>
      </tr>`;
    })
    .join('\n');
}

function buildReportCss(): string {
  return `:root {
  --bg: #f8fafc;
  --surface: #ffffff;
  --surface-subtle: #f1f5f9;
  --border: #e2e8f0;
  --text: #0f172a;
  --text-muted: #64748b;
  --accent: #0284c7;
  --accent-soft: #e0f2fe;
  --positive: #059669;
  --positive-soft: #d1fae5;
  --negative: #d97706;
  --negative-soft: #fef3c7;
  --shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
}
[data-theme="dark"] {
  --bg: #070b14;
  --surface: #0f172a;
  --surface-subtle: #1e293b;
  --border: #1e293b;
  --text: #f1f5f9;
  --text-muted: #94a3b8;
  --accent: #38bdf8;
  --accent-soft: rgba(56, 189, 248, 0.14);
  --positive: #34d399;
  --positive-soft: rgba(52, 211, 153, 0.14);
  --negative: #fbbf24;
  --negative-soft: rgba(251, 191, 36, 0.14);
  --shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.5;
  padding: 24px 16px 40px;
}
.container { max-width: 1200px; margin: 0 auto; display: flex; flex-direction: column; gap: 20px; }
.header-card, .panel {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: var(--shadow);
  padding: 20px;
}
.header-top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 16px; }
.brand-kicker { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--accent); margin: 0 0 4px; }
h1 { margin: 0; font-size: 24px; line-height: 1.25; }
.meta-row { display: flex; flex-wrap: wrap; gap: 10px 18px; margin-top: 12px; font-size: 13px; color: var(--text-muted); }
.meta-pill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; background: var(--surface-subtle); }
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
.btn {
  appearance: none;
  border: 1px solid var(--border);
  background: var(--surface-subtle);
  color: var(--text);
  border-radius: 8px;
  padding: 8px 12px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.btn:hover { border-color: var(--accent); }
.btn-primary { background: var(--accent); color: #ffffff; border-color: var(--accent); }
[data-theme="dark"] .btn-primary { color: #0f172a; }
.kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
.kpi-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 14px 16px;
  box-shadow: var(--shadow);
}
.kpi-label { font-size: 12px; font-weight: 600; color: var(--text-muted); margin: 0; }
.kpi-value { font-size: 22px; font-weight: 700; margin: 6px 0 2px; font-variant-numeric: tabular-nums; }
.kpi-sub { font-size: 12px; color: var(--text-muted); margin: 0; }
.toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 14px; }
.search-input {
  min-width: 240px;
  flex: 1 1 260px;
  max-width: 380px;
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font-size: 13px;
}
.filter-group { display: flex; flex-wrap: wrap; gap: 6px; }
.filter-btn {
  appearance: none;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-muted);
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.filter-btn.active { background: var(--accent-soft); color: var(--accent); border-color: var(--accent); }
.section-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 12px; }
.section-title { margin: 0; font-size: 16px; font-weight: 700; }
.chart-legend { display: flex; gap: 14px; font-size: 12px; color: var(--text-muted); }
.legend-item { display: inline-flex; align-items: center; gap: 6px; }
.legend-dot { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
.dot-worked { background: var(--accent); }
.dot-expected { background: var(--text-muted); opacity: 0.45; }
.chart-list { display: flex; flex-direction: column; gap: 8px; }
.chart-row { display: grid; grid-template-columns: 92px 1fr 120px; align-items: center; gap: 10px; font-size: 12px; }
.chart-date { font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.chart-track { position: relative; height: 16px; border-radius: 6px; background: var(--surface-subtle); overflow: hidden; }
.chart-expected { position: absolute; top: 0; bottom: 0; border-right: 2px dashed var(--text-muted); opacity: 0.7; }
.chart-bar { height: 100%; border-radius: 6px; background: var(--accent); transition: width 0.2s ease; }
.chart-bar.overtime { background: var(--positive); }
.chart-bar.deficit { background: var(--negative); }
.chart-bar.incomplete { background: var(--text-muted); opacity: 0.45; }
.chart-meta { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 10px; }
table { width: 100%; border-collapse: collapse; font-size: 13px; }
thead th {
  position: sticky;
  top: 0;
  background: var(--surface-subtle);
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  text-align: left;
  padding: 10px 10px;
  border-bottom: 1px solid var(--border);
  white-space: nowrap;
}
thead th.num { text-align: right; }
.sort-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  text-transform: inherit;
  letter-spacing: inherit;
  cursor: pointer;
  padding: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
tbody td, tfoot td { padding: 10px 10px; border-bottom: 1px solid var(--border); white-space: nowrap; }
tfoot td { background: var(--surface-subtle); font-weight: 700; border-bottom: none; }
tbody tr.data-row:hover { background: var(--surface-subtle); }
tbody tr.expandable { cursor: pointer; }
.num { text-align: right; font-variant-numeric: tabular-nums; }
.strong { font-weight: 700; }
.date-cell { display: inline-flex; align-items: center; gap: 6px; }
.date-main { font-weight: 600; font-variant-numeric: tabular-nums; }
.date-sub { font-size: 11px; color: var(--text-muted); }
.badge { display: inline-flex; align-items: center; padding: 2px 7px; border-radius: 999px; font-size: 10px; font-weight: 700; }
.badge-warn { background: var(--negative-soft); color: var(--negative); }
.badge-muted { background: var(--surface-subtle); color: var(--text-muted); }
.badge-info { background: var(--accent-soft); color: var(--accent); }
.tone-positive { color: var(--positive); }
.tone-negative { color: var(--negative); }
.tone-muted { color: var(--text-muted); }
.tone-neutral { color: var(--text); }
.detail-row td { background: var(--bg); white-space: normal; padding: 12px 14px; }
.detail-grid { display: grid; gap: 10px; font-size: 12px; }
.detail-title { font-weight: 700; margin: 0 0 4px; color: var(--text); }
.detail-list { margin: 0; padding-left: 18px; color: var(--text-muted); }
.empty-cell { text-align: center; padding: 28px 12px; color: var(--text-muted); }
.hint { font-size: 12px; color: var(--text-muted); margin: 8px 0 0; }
.footer { text-align: center; font-size: 12px; color: var(--text-muted); padding-top: 6px; }
@media (max-width: 640px) {
  .chart-row { grid-template-columns: 78px 1fr 96px; }
}
@media print {
  body { background: #ffffff !important; color: #0f172a !important; padding: 0; }
  .no-print { display: none !important; }
  .header-card, .panel, .kpi-card {
    background: #ffffff !important;
    color: #0f172a !important;
    box-shadow: none !important;
    border-color: #cbd5e1 !important;
    break-inside: avoid;
  }
  thead th { position: static; background: #f1f5f9 !important; color: #334155 !important; }
  tfoot td { background: #f1f5f9 !important; color: #0f172a !important; }
  .table-wrap { overflow: visible; border-color: #cbd5e1 !important; }
}`;
}

function buildReportScript(): string {
  return `(function () {
  const dataEl = document.getElementById('ttw-report-data');
  if (!dataEl) return;
  const payload = JSON.parse(dataEl.textContent || '{}');
  const days = Array.isArray(payload.days) ? payload.days : [];
  const labels = payload.labels || {};
  const state = {
    theme: 'dark',
    search: '',
    filter: 'all',
    sortKey: 'date',
    sortDir: 'asc',
    expanded: {}
  };

  const themeBtn = document.getElementById('ttw-theme-btn');
  const printBtn = document.getElementById('ttw-print-btn');
  const searchInput = document.getElementById('ttw-search-input');
  const filterBtns = document.querySelectorAll('[data-filter]');
  const sortBtns = document.querySelectorAll('[data-sort]');
  const tbody = document.getElementById('ttw-table-body');
  const chartList = document.getElementById('ttw-chart-list');

  function makeEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  function updateThemeButton() {
    if (!themeBtn) return;
    themeBtn.textContent = state.theme === 'dark' ? (labels.themeLight || 'Light') : (labels.themeDark || 'Dark');
    themeBtn.setAttribute('aria-pressed', state.theme === 'dark' ? 'true' : 'false');
  }

  function matchesFilter(day) {
    if (state.filter === 'completed' && !day.completed) return false;
    if (state.filter === 'overtime' && day.extraMinutes <= 0) return false;
    if (state.filter === 'deficit' && day.owedMinutes <= 0) return false;
    if (state.filter === 'incomplete' && day.completed) return false;
    if (state.search && day.searchText.indexOf(state.search) === -1) return false;
    return true;
  }

  function compareDays(a, b) {
    const dir = state.sortDir === 'asc' ? 1 : -1;
    if (state.sortKey === 'worked') {
      const aw = a.workedMinutes === null ? -1 : a.workedMinutes;
      const bw = b.workedMinutes === null ? -1 : b.workedMinutes;
      return (aw - bw) * dir || a.workDate.localeCompare(b.workDate);
    }
    if (state.sortKey === 'balance') {
      const ab = a.balanceSortValue === null ? -999999 : a.balanceSortValue;
      const bb = b.balanceSortValue === null ? -999999 : b.balanceSortValue;
      return (ab - bb) * dir || a.workDate.localeCompare(b.workDate);
    }
    return a.workDate.localeCompare(b.workDate) * dir;
  }

  function renderChart(filteredDays) {
    if (!chartList) return;
    while (chartList.firstChild) chartList.removeChild(chartList.firstChild);

    if (filteredDays.length === 0) {
      chartList.appendChild(makeEl('p', 'hint', labels.noMatchingRows || 'No matching rows.'));
      return;
    }

    let maxMinutes = 60;
    for (let i = 0; i < filteredDays.length; i++) {
      const item = filteredDays[i];
      if (item.workedMinutes !== null && item.workedMinutes > maxMinutes) maxMinutes = item.workedMinutes;
      if (item.expectedMinutes > maxMinutes) maxMinutes = item.expectedMinutes;
    }

    for (let j = 0; j < filteredDays.length; j++) {
      const day = filteredDays[j];
      const row = makeEl('div', 'chart-row');
      const dateSpan = makeEl('span', 'chart-date', day.shortDate + ' ' + day.weekday);
      const track = makeEl('div', 'chart-track');

      if (day.expectedMinutes > 0) {
        const exp = makeEl('div', 'chart-expected');
        exp.style.width = Math.min(100, (day.expectedMinutes / maxMinutes) * 100) + '%';
        track.appendChild(exp);
      }

      const barTone = !day.completed ? 'incomplete' : day.extraMinutes > 0 ? 'overtime' : day.owedMinutes > 0 ? 'deficit' : '';
      const bar = makeEl('div', 'chart-bar ' + barTone);
      const workedVal = day.workedMinutes !== null ? day.workedMinutes : 0;
      bar.style.width = Math.min(100, (workedVal / maxMinutes) * 100) + '%';
      track.appendChild(bar);

      const metaText = day.workedDisplay + ' / ' + day.balanceDisplay;
      const metaSpan = makeEl('span', 'chart-meta', metaText);

      row.appendChild(dateSpan);
      row.appendChild(track);
      row.appendChild(metaSpan);
      chartList.appendChild(row);
    }
  }

  function createDetailRow(day) {
    const tr = makeEl('tr', 'detail-row');
    const td = makeEl('td');
    td.setAttribute('colspan', '11');
    const grid = makeEl('div', 'detail-grid');

    if (day.notes) {
      const noteWrap = makeEl('div');
      noteWrap.appendChild(makeEl('p', 'detail-title', labels.notesLabel || 'Notes'));
      noteWrap.appendChild(makeEl('span', 'tone-muted', day.notes));
      grid.appendChild(noteWrap);
    }

    if (day.timeOffs && day.timeOffs.length > 0) {
      const toWrap = makeEl('div');
      toWrap.appendChild(makeEl('p', 'detail-title', labels.timeOffsLabel || 'Time off'));
      const ul = makeEl('ul', 'detail-list');
      for (let k = 0; k < day.timeOffs.length; k++) {
        const entry = day.timeOffs[k];
        const reasonText = entry.reason ? entry.reason : (labels.noReasonLabel || 'No reason');
        ul.appendChild(makeEl('li', null, entry.startDisplay + ' - ' + entry.endDisplay + ' (' + entry.durationDisplay + ') — ' + reasonText));
      }
      toWrap.appendChild(ul);
      grid.appendChild(toWrap);
    }

    td.appendChild(grid);
    tr.appendChild(td);
    return tr;
  }

  function toggleDayDetails(workDate) {
    state.expanded[workDate] = !state.expanded[workDate];
    render();
  }

  function renderTable(filteredDays) {
    if (!tbody) return;
    while (tbody.firstChild) tbody.removeChild(tbody.firstChild);

    if (filteredDays.length === 0) {
      const emptyTr = makeEl('tr');
      const emptyTd = makeEl('td', 'empty-cell', labels.noMatchingRows || 'No matching rows.');
      emptyTd.setAttribute('colspan', '11');
      emptyTr.appendChild(emptyTd);
      tbody.appendChild(emptyTr);
      return;
    }

    for (let i = 0; i < filteredDays.length; i++) {
      (function (day) {
        const tr = makeEl('tr', day.hasDetails ? 'data-row expandable' : 'data-row');
        tr.setAttribute('data-work-date', day.workDate);

        if (day.hasDetails) {
          tr.setAttribute('tabindex', '0');
          tr.setAttribute('aria-expanded', state.expanded[day.workDate] ? 'true' : 'false');
          tr.addEventListener('click', function () { toggleDayDetails(day.workDate); });
          tr.addEventListener('keydown', function (ev) {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              toggleDayDetails(day.workDate);
            }
          });
        }

        const dateTd = makeEl('td', 'col-date');
        const dateWrap = makeEl('div', 'date-cell');
        dateWrap.appendChild(makeEl('span', 'date-main', day.shortDate));
        dateWrap.appendChild(makeEl('span', 'date-sub', day.weekday));
        if (!day.completed) dateWrap.appendChild(makeEl('span', 'badge badge-warn', labels.incompleteBadge || 'Incomplete'));
        if (!day.isWorkingDay) dateWrap.appendChild(makeEl('span', 'badge badge-muted', labels.nonWorkingBadge || 'Off'));
        if (day.hasDetails) dateWrap.appendChild(makeEl('span', 'badge badge-info', labels.detailsLabel || 'Details'));
        dateTd.appendChild(dateWrap);
        tr.appendChild(dateTd);

        tr.appendChild(makeEl('td', 'num', day.startDisplay));
        tr.appendChild(makeEl('td', 'num', day.lunchDisplay));
        tr.appendChild(makeEl('td', 'num', day.returnDisplay));
        tr.appendChild(makeEl('td', 'num', day.endDisplay));
        tr.appendChild(makeEl('td', 'num', day.morningDisplay));
        tr.appendChild(makeEl('td', 'num', day.lunchBreakDisplay));
        tr.appendChild(makeEl('td', 'num', day.afternoonDisplay));
        tr.appendChild(makeEl('td', 'num ' + (day.hasTimeOff ? 'tone-neutral' : 'tone-muted'), day.timeOffDisplay));
        tr.appendChild(makeEl('td', 'num strong', day.workedDisplay));

        const balTone = day.balanceTone === 'positive' ? 'tone-positive' : day.balanceTone === 'negative' ? 'tone-negative' : day.balanceTone === 'muted' ? 'tone-muted' : 'tone-neutral';
        tr.appendChild(makeEl('td', 'num strong ' + balTone, day.balanceDisplay));

        tbody.appendChild(tr);

        if (day.hasDetails && state.expanded[day.workDate]) {
          tbody.appendChild(createDetailRow(day));
        }
      })(filteredDays[i]);
    }
  }

  function updateSortHeaders() {
    for (let i = 0; i < sortBtns.length; i++) {
      const btn = sortBtns[i];
      const key = btn.getAttribute('data-sort');
      const th = btn.parentElement;
      const arrow = btn.querySelector('.sort-indicator');
      if (key === state.sortKey) {
        if (th) th.setAttribute('aria-sort', state.sortDir === 'asc' ? 'ascending' : 'descending');
        if (arrow) arrow.textContent = state.sortDir === 'asc' ? '↑' : '↓';
      } else {
        if (th) th.setAttribute('aria-sort', 'none');
        if (arrow) arrow.textContent = '↕';
      }
    }
  }

  function render() {
    const filtered = days.filter(matchesFilter).sort(compareDays);
    renderChart(filtered);
    renderTable(filtered);
    updateSortHeaders();
  }

  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', state.theme);
      updateThemeButton();
    });
  }

  if (printBtn) {
    printBtn.addEventListener('click', function () { window.print(); });
  }

  if (searchInput) {
    searchInput.addEventListener('input', function (ev) {
      state.search = String(ev.target.value || '').trim().toLowerCase();
      render();
    });
  }

  for (let i = 0; i < filterBtns.length; i++) {
    (function (btn) {
      btn.addEventListener('click', function () {
        state.filter = btn.getAttribute('data-filter') || 'all';
        for (let j = 0; j < filterBtns.length; j++) {
          const isActive = filterBtns[j] === btn;
          filterBtns[j].classList.toggle('active', isActive);
          filterBtns[j].setAttribute('aria-pressed', isActive ? 'true' : 'false');
        }
        render();
      });
    })(filterBtns[i]);
  }

  for (let j = 0; j < sortBtns.length; j++) {
    (function (btn) {
      btn.addEventListener('click', function () {
        const key = btn.getAttribute('data-sort') || 'date';
        if (state.sortKey === key) {
          state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        } else {
          state.sortKey = key;
          state.sortDir = 'asc';
        }
        render();
      });
    })(sortBtns[j]);
  }

  updateThemeButton();
  render();
})();`;
}

export function generateMonthlyHtmlReport(
  report: MonthlyReportDto,
  options: HtmlReportOptions,
): string {
  const { locale, timeFormat, userName, labels, generatedAt = new Date() } = options;
  const monthTitle = formatMonthTitle(report.month, locale);
  const generatedLabel = formatGeneratedTimestamp(generatedAt, locale, timeFormat);
  const mappedDays = report.days.map(day => mapDayForReport(day, locale, timeFormat));
  const dailyAverageMinutes = getDailyAverageMinutes(report.summary);

  const completedLabel =
    report.summary.completedDays === 1
      ? labels.summary.oneDay
      : interpolate(labels.summary.manyDays, { count: report.summary.completedDays });

  const recordedSubtitle = interpolate(labels.summary.recordedOfTotal, {
    completed: report.summary.completedDays,
    recorded: report.summary.recordedDays,
  });

  const netBalanceText = formatSignedBalance(report.summary.netMinutes);
  const netBalanceTone =
    report.summary.netMinutes > 0
      ? 'tone-positive'
      : report.summary.netMinutes < 0
        ? 'tone-negative'
        : 'tone-neutral';
  const netBalanceSubtitle =
    report.summary.netMinutes > 0
      ? labels.summary.extraLabel
      : report.summary.netMinutes < 0
        ? labels.summary.owedLabel
        : labels.summary.balancedLabel;

  const embeddedData: EmbeddedReportData = {
    month: report.month,
    days: mappedDays,
    labels: {
      incompleteBadge: labels.row.incompleteBadge,
      nonWorkingBadge: labels.row.nonWorkingBadge,
      notesLabel: labels.row.notesLabel,
      timeOffsLabel: labels.row.timeOffsLabel,
      noReasonLabel: labels.row.noReasonLabel,
      detailsLabel: labels.row.detailsLabel,
      themeDark: labels.htmlReport.themeDark,
      themeLight: labels.htmlReport.themeLight,
      noMatchingRows: labels.htmlReport.noMatchingRows,
      chartWorkedLegend: labels.htmlReport.chartWorkedLegend,
      chartExpectedLegend: labels.htmlReport.chartExpectedLegend,
    },
  };

  const collaboratorMeta = userName?.trim()
    ? `<span class="meta-pill"><strong>${escapeHtml(labels.htmlReport.collaboratorLabel)}:</strong> ${escapeHtml(userName.trim())}</span>`
    : '';

  const toleranceText = `+${report.schedule.minOvertimeMinutes}m / -${report.schedule.minOwedMinutes}m`;

  return `<!DOCTYPE html>
<html lang="${escapeHtml(locale)}" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(labels.htmlReport.reportTitle)} — ${escapeHtml(monthTitle)}</title>
  <style>${buildReportCss()}</style>
</head>
<body>
  <main class="container">
    <header class="header-card">
      <div class="header-top">
        <div>
          <p class="brand-kicker">Time to Work</p>
          <h1>${escapeHtml(labels.htmlReport.reportTitle)} — ${escapeHtml(monthTitle)}</h1>
        </div>
        <div class="actions no-print">
          <button type="button" id="ttw-theme-btn" class="btn" aria-pressed="true">${escapeHtml(labels.htmlReport.themeLight)}</button>
          <button type="button" id="ttw-print-btn" class="btn btn-primary">${escapeHtml(labels.htmlReport.printButton)}</button>
        </div>
      </div>
      <div class="meta-row">
        ${collaboratorMeta}
        <span class="meta-pill"><strong>${escapeHtml(labels.htmlReport.generatedAtLabel)}:</strong> ${escapeHtml(generatedLabel)}</span>
        <span class="meta-pill"><strong>${escapeHtml(labels.htmlReport.dailyTargetLabel)}:</strong> ${escapeHtml(formatDuration(report.schedule.expectedDailyMinutes))}</span>
        <span class="meta-pill"><strong>${escapeHtml(labels.htmlReport.minLunchLabel)}:</strong> ${escapeHtml(formatDuration(report.schedule.minLunchMinutes))}</span>
        <span class="meta-pill"><strong>${escapeHtml(labels.htmlReport.toleranceLabel)}:</strong> ${escapeHtml(toleranceText)}</span>
        <span class="meta-pill"><strong>${escapeHtml(labels.htmlReport.timezoneLabel)}:</strong> ${escapeHtml(report.schedule.timezone)}</span>
      </div>
    </header>

    <section class="kpi-grid">
      <article class="kpi-card">
        <p class="kpi-label">${escapeHtml(labels.summary.completedDays)}</p>
        <p class="kpi-value">${escapeHtml(completedLabel)}</p>
        <p class="kpi-sub">${escapeHtml(recordedSubtitle)}</p>
      </article>
      <article class="kpi-card">
        <p class="kpi-label">${escapeHtml(labels.summary.totalWorked)}</p>
        <p class="kpi-value">${escapeHtml(formatDuration(report.summary.totalWorkedMinutes))}</p>
        <p class="kpi-sub">${escapeHtml(labels.summary.dailyAverage)}: ${escapeHtml(formatOptionalDuration(dailyAverageMinutes))}</p>
      </article>
      <article class="kpi-card">
        <p class="kpi-label">${escapeHtml(labels.summary.expectedHours)}</p>
        <p class="kpi-value">${escapeHtml(formatDuration(report.summary.totalExpectedMinutes))}</p>
        <p class="kpi-sub">${escapeHtml(labels.table.timeOff)}: ${escapeHtml(formatDuration(report.summary.totalTimeOffMinutes))}</p>
      </article>
      <article class="kpi-card">
        <p class="kpi-label">${escapeHtml(labels.summary.netBalance)}</p>
        <p class="kpi-value ${netBalanceTone}">${escapeHtml(netBalanceText)}</p>
        <p class="kpi-sub">${escapeHtml(netBalanceSubtitle)}</p>
      </article>
    </section>

    <section class="panel">
      <div class="toolbar no-print">
        <input
          type="search"
          id="ttw-search-input"
          class="search-input"
          aria-label="${escapeHtml(labels.htmlReport.searchLabel)}"
          placeholder="${escapeHtml(labels.htmlReport.searchPlaceholder)}"
        />
        <div class="filter-group" role="group" aria-label="${escapeHtml(labels.htmlReport.searchLabel)}">
          <button type="button" class="filter-btn active" data-filter="all" aria-pressed="true">${escapeHtml(labels.htmlReport.filterAll)}</button>
          <button type="button" class="filter-btn" data-filter="completed" aria-pressed="false">${escapeHtml(labels.htmlReport.filterCompleted)}</button>
          <button type="button" class="filter-btn" data-filter="overtime" aria-pressed="false">${escapeHtml(labels.htmlReport.filterOvertime)}</button>
          <button type="button" class="filter-btn" data-filter="deficit" aria-pressed="false">${escapeHtml(labels.htmlReport.filterDeficit)}</button>
          <button type="button" class="filter-btn" data-filter="incomplete" aria-pressed="false">${escapeHtml(labels.htmlReport.filterIncomplete)}</button>
        </div>
      </div>

      <div class="section-head">
        <h2 class="section-title">${escapeHtml(labels.htmlReport.chartTitle)}</h2>
        <div class="chart-legend">
          <span class="legend-item"><span class="legend-dot dot-worked"></span>${escapeHtml(labels.htmlReport.chartWorkedLegend)}</span>
          <span class="legend-item"><span class="legend-dot dot-expected"></span>${escapeHtml(labels.htmlReport.chartExpectedLegend)}</span>
        </div>
      </div>
      <div id="ttw-chart-list" class="chart-list"></div>
    </section>

    <section class="panel">
      <div class="section-head">
        <h2 class="section-title">${escapeHtml(labels.table.title)}</h2>
        <span class="hint no-print">${escapeHtml(labels.htmlReport.clickRowHint)}</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th aria-sort="ascending">
                <button type="button" class="sort-btn" data-sort="date">
                  <span>${escapeHtml(labels.table.date)}</span>
                  <span class="sort-indicator">↑</span>
                </button>
              </th>
              <th class="num">${escapeHtml(labels.table.start)}</th>
              <th class="num">${escapeHtml(labels.table.lunch)}</th>
              <th class="num">${escapeHtml(labels.table.return)}</th>
              <th class="num">${escapeHtml(labels.table.end)}</th>
              <th class="num">${escapeHtml(labels.table.morning)}</th>
              <th class="num">${escapeHtml(labels.table.lunchBreak)}</th>
              <th class="num">${escapeHtml(labels.table.afternoon)}</th>
              <th class="num">${escapeHtml(labels.table.timeOff)}</th>
              <th class="num" aria-sort="none">
                <button type="button" class="sort-btn" data-sort="worked">
                  <span>${escapeHtml(labels.table.worked)}</span>
                  <span class="sort-indicator">↕</span>
                </button>
              </th>
              <th class="num" aria-sort="none">
                <button type="button" class="sort-btn" data-sort="balance">
                  <span>${escapeHtml(labels.table.balance)}</span>
                  <span class="sort-indicator">↕</span>
                </button>
              </th>
            </tr>
          </thead>
          <tbody id="ttw-table-body">
            ${renderInitialTableRows(mappedDays, labels)}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="5">${escapeHtml(labels.table.totals)}</td>
              <td class="num">${escapeHtml(formatDuration(report.summary.totalMorningMinutes))}</td>
              <td class="num">${escapeHtml(formatDuration(report.summary.totalLunchMinutes))}</td>
              <td class="num">${escapeHtml(formatDuration(report.summary.totalAfternoonMinutes))}</td>
              <td class="num">${escapeHtml(formatDuration(report.summary.totalTimeOffMinutes))}</td>
              <td class="num">${escapeHtml(formatDuration(report.summary.totalWorkedMinutes))}</td>
              <td class="num ${netBalanceTone}">${escapeHtml(netBalanceText)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>

    <footer class="footer">${escapeHtml(labels.htmlReport.footerAttribution)}</footer>
  </main>

  <script type="application/json" id="ttw-report-data">${safeJsonSerialize(embeddedData)}</script>
  <script>${buildReportScript()}</script>
</body>
</html>`;
}

export function downloadHtmlReport(filename: string, htmlContent: string): void {
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);

  try {
    link.click();
  } finally {
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  }
}
