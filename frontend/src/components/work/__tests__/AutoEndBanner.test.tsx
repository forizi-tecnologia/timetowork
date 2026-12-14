import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import type { WorkSessionDto } from '@/types/work';
import { localHHMMToIso } from '@/utils/timeTracking';
import { AutoEndBanner, type AutoEndBannerProps } from '../AutoEndBanner';

const PENDING_SESSION: WorkSessionDto = {
  id: 'session-prev',
  workDate: '2026-12-13',
  startTime: localHHMMToIso('2026-12-13', '08:30'),
  lunchTime: localHHMMToIso('2026-12-13', '12:00'),
  returnTime: localHHMMToIso('2026-12-13', '13:00'),
  endTime: localHHMMToIso('2026-12-13', '17:35'),
  notes: null,
  autoEnded: true,
  autoEndConfirmedAt: null,
  timeOffs: [],
  snackBreaks: [],
};

function renderBanner(overrides: Partial<AutoEndBannerProps> = {}, locale: 'en-US' | 'pt-BR' = 'en-US') {
  window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);

  const props: AutoEndBannerProps = {
    pendingConfirmations: [PENDING_SESSION],
    timeFormat: '24h',
    confirmingDate: null,
    submitting: false,
    onEdit: vi.fn(),
    onConfirm: vi.fn(),
    ...overrides,
  };

  return {
    props,
    ...render(
      <I18nProvider>
        <AutoEndBanner {...props} />
      </I18nProvider>,
    ),
  };
}

describe('AutoEndBanner', () => {
  it('should render nothing when pendingConfirmations is empty', () => {
    renderBanner({ pendingConfirmations: [] });

    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('should render formatted date and time and trigger Edit and Confirm actions', async () => {
    const user = userEvent.setup();
    const { props } = renderBanner();

    expect(
      screen.getByRole('region', { name: 'Pending automatic end time confirmations' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('End time automatically recorded on 13/12/2026 at 17:35.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Confirm the time or edit if you finished at another time.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(props.onEdit).toHaveBeenCalledWith(PENDING_SESSION);

    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(props.onConfirm).toHaveBeenCalledWith('2026-12-13');
  });

  it('should support 12h time format and pt-BR translations', () => {
    renderBanner({ timeFormat: '12h' }, 'pt-BR');

    expect(
      screen.getByText('Saída automática registrada em 13/12/2026 às 05:35 PM.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar' })).toBeInTheDocument();
  });

  it('should disable actions and show loading state while confirming', () => {
    renderBanner({ confirmingDate: '2026-12-13', submitting: true });

    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
    const confirmButton = screen.getByRole('button', { name: /Confirm/i });
    expect(confirmButton).toBeDisabled();
    expect(confirmButton).toHaveAttribute('aria-busy', 'true');
  });
});
