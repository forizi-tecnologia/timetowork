import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import { DatePicker } from '../DatePicker';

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

describe('DatePicker', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = createMemoryStorage();
    vi.stubGlobal('localStorage', storage);
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: storage,
    });
    storage.setItem(LOCALE_STORAGE_KEY, 'en-US');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('should display DD/MM/YYYY and allow navigating months and selecting a day', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <I18nProvider>
        <DatePicker
          value="2026-12-12"
          onChange={onChange}
          ariaLabel="Select work date"
          workingDays={[1, 2, 3, 4, 5]}
        />
      </I18nProvider>,
    );

    const trigger = screen.getByRole('button', { name: 'Select work date' });
    expect(trigger).toHaveTextContent('12/12/2026');

    await user.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Select work date' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByRole('button', { name: 'Select month and year' })).toHaveTextContent(
      'November 2026',
    );

    await user.click(screen.getByRole('button', { name: '20/11/2026' }));
    expect(onChange).toHaveBeenCalledWith('2026-11-20');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('should support month switcher, Today shortcut, and Escape to close', async () => {
    const user = userEvent.setup();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-12T12:00:00'));
    const onChange = vi.fn();

    render(
      <I18nProvider>
        <DatePicker value="2026-10-05" onChange={onChange} ariaLabel="Select work date" />
      </I18nProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Select work date' }));
    await user.click(screen.getByRole('button', { name: 'Select month and year' }));

    await user.click(screen.getByRole('button', { name: 'Aug' }));
    expect(screen.getByRole('button', { name: 'Select month and year' })).toHaveTextContent(
      'August 2026',
    );

    await user.click(screen.getByRole('button', { name: 'Today' }));
    expect(onChange).toHaveBeenCalledWith('2026-12-12');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Select work date' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('should render localized Portuguese calendar labels when pt-BR is active', async () => {
    const user = userEvent.setup();
    storage.setItem(LOCALE_STORAGE_KEY, 'pt-BR');

    render(
      <I18nProvider>
        <DatePicker value="2026-12-12" onChange={vi.fn()} ariaLabel="Selecionar data de trabalho" />
      </I18nProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Selecionar data de trabalho' }));
    expect(screen.getByRole('button', { name: 'Selecionar mês e ano' })).toHaveTextContent(
      'Dezembro de 2026',
    );
    expect(screen.getByRole('button', { name: 'Hoje' })).toBeInTheDocument();
  });
});
