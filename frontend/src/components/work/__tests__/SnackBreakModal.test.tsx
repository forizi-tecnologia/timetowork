import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import type { LocalSnackBreakEntry, WorkDayEvents } from '@/utils/timeTracking';
import { SnackBreakModal, type SnackBreakModalProps } from '../SnackBreakModal';

const BASE_EVENTS: WorkDayEvents = {
  start: '08:30',
  lunch: null,
  return: null,
  end: null,
};

const COMPLETED_SNACK: LocalSnackBreakEntry = {
  id: 'sb-1',
  period: 'MORNING',
  start: '10:00',
  end: '10:15',
  startIso: '2026-12-13T10:00:00.000Z',
  endIso: '2026-12-13T10:15:00.000Z',
};

function renderModal(overrides: Partial<SnackBreakModalProps> = {}) {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, 'en-US');

  const props: SnackBreakModalProps = {
    open: true,
    onClose: vi.fn(),
    snackBreakMode: 'TWO_PERIODS',
    snackBreakMinutes: 15,
    events: BASE_EVENTS,
    snackBreaks: [],
    activeSnack: null,
    remainingSeconds: null,
    locked: false,
    submitting: false,
    timeFormat: '24h',
    errorMessage: '',
    onStartSnack: vi.fn(),
    onStopSnack: vi.fn(),
    onUpdateSnack: vi.fn().mockResolvedValue(true),
    onDeleteSnack: vi.fn(),
    onClearError: vi.fn(),
    ...overrides,
  };

  return {
    props,
    ...render(
      <I18nProvider>
        <SnackBreakModal {...props} />
      </I18nProvider>,
    ),
  };
}

describe('SnackBreakModal', () => {
  it('should display simplified large countdown timer and enabled Start button without configuration clutter', async () => {
    const user = userEvent.setup();
    const { props } = renderModal();

    expect(screen.getByText('Snack Break')).toBeInTheDocument();
    expect(screen.getByTestId('snack-countdown')).toHaveTextContent('15:00');
    expect(screen.queryByText(/2 periods/)).not.toBeInTheDocument();
    expect(screen.queryByText('No snack breaks recorded today.')).not.toBeInTheDocument();

    const startButton = screen.getByRole('button', { name: 'Start' });
    expect(startButton).toBeEnabled();

    await user.click(startButton);
    expect(props.onStartSnack).toHaveBeenCalledTimes(1);
  });

  it('should disable Start button when workday not started, on lunch, ended, locked, or limit reached', () => {
    const { rerender } = renderModal({
      events: { start: null, lunch: null, return: null, end: null },
    });
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    expect(
      screen.getByText('Register workday start time before starting a snack break.'),
    ).toBeInTheDocument();

    rerender(
      <I18nProvider>
        <SnackBreakModal
          open
          onClose={vi.fn()}
          snackBreakMode="TWO_PERIODS"
          snackBreakMinutes={15}
          events={{ start: '08:30', lunch: '12:00', return: null, end: null }}
          snackBreaks={[]}
          activeSnack={null}
          remainingSeconds={null}
          locked={false}
          submitting={false}
          timeFormat="24h"
          errorMessage=""
          onStartSnack={vi.fn()}
          onStopSnack={vi.fn()}
          onUpdateSnack={vi.fn().mockResolvedValue(true)}
          onDeleteSnack={vi.fn()}
        />
      </I18nProvider>,
    );
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    expect(
      screen.getByText('Finish your lunch break before starting a snack break.'),
    ).toBeInTheDocument();

    rerender(
      <I18nProvider>
        <SnackBreakModal
          open
          onClose={vi.fn()}
          snackBreakMode="SINGLE_PERIOD"
          snackBreakMinutes={15}
          events={{ start: '08:30', lunch: '12:00', return: '13:00', end: null }}
          snackBreaks={[COMPLETED_SNACK]}
          activeSnack={null}
          remainingSeconds={null}
          locked={false}
          submitting={false}
          timeFormat="24h"
          errorMessage=""
          onStartSnack={vi.fn()}
          onStopSnack={vi.fn()}
          onUpdateSnack={vi.fn().mockResolvedValue(true)}
          onDeleteSnack={vi.fn()}
        />
      </I18nProvider>,
    );
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
    expect(screen.getByText('Daily snack break allowance limit reached.')).toBeInTheDocument();
  });

  it('should render positive countdown and exceeded overtime warning with Stop and Minimize buttons', async () => {
    const user = userEvent.setup();
    const activeSnack: LocalSnackBreakEntry = {
      id: 'sb-active',
      period: 'MORNING',
      start: '10:00',
      end: null,
      startIso: '2026-12-13T10:00:00.000Z',
      endIso: null,
    };

    const { rerender, props } = renderModal({
      activeSnack,
      remainingSeconds: 895,
    });

    expect(screen.getByTestId('snack-countdown')).toHaveTextContent('14:55');
    expect(screen.getByText('Remaining time')).toBeInTheDocument();
    expect(
      screen.queryByText('Exceeding allowance — overtime will be recorded as time off'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Minimize' }));
    expect(props.onClose).toHaveBeenCalledTimes(1);

    rerender(
      <I18nProvider>
        <SnackBreakModal
          {...props}
          activeSnack={activeSnack}
          remainingSeconds={-75}
        />
      </I18nProvider>,
    );

    expect(screen.getByTestId('snack-countdown')).toHaveTextContent('-01:15');
    expect(screen.getByText('Overtime elapsed')).toBeInTheDocument();
    expect(
      screen.getByText('Exceeding allowance — overtime will be recorded as time off'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(props.onStopSnack).toHaveBeenCalledWith('sb-active');
  });

  it('should validate inline edit form and confirm deletion of recorded snack breaks', async () => {
    const user = userEvent.setup();
    const { props } = renderModal({
      snackBreaks: [COMPLETED_SNACK],
    });

    expect(screen.getByText('10:00 – 10:15')).toBeInTheDocument();
    expect(screen.getAllByText('15m').length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: 'Edit Morning snack break' }));

    const dialog = screen.getByRole('dialog');
    const endHourInput = within(dialog).getByLabelText(/^End time/, { selector: 'input' });
    const endMinuteInput = within(dialog).getByLabelText('Minutes (End time)');
    await user.clear(endHourInput);
    await user.clear(endMinuteInput);
    await user.type(endHourInput, '0950');

    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Start time must be earlier than end time.')).toBeInTheDocument();
    expect(props.onUpdateSnack).not.toHaveBeenCalled();

    await user.clear(endHourInput);
    await user.clear(endMinuteInput);
    await user.type(endHourInput, '1020');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(props.onUpdateSnack).toHaveBeenCalledWith('sb-1', '10:00', '10:20');

    await user.click(screen.getByRole('button', { name: 'Delete Morning snack break' }));
    expect(
      screen.getByText('Remove this snack break and any linked overtime?'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(props.onDeleteSnack).toHaveBeenCalledWith('sb-1');
  });
});
