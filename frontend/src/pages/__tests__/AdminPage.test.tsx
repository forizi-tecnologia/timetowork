import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider, LOCALE_STORAGE_KEY } from '@/contexts/I18nContext';
import { LoadingProvider } from '@/contexts/LoadingContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { PreferencesProvider } from '@/contexts/PreferencesContext';
import { AuthContext, type AuthContextValue } from '@/hooks/useAuth';
import { adminService } from '@/services/adminService';
import type { AdminErrorLogDto, AdminUserDto } from '@/types/admin';
import type { SupportedLocale, UserDto } from '@/types/auth';
import * as errorLogExport from '@/utils/errorLogExport';
import { AdminPage } from '../AdminPage';

vi.mock('@/services/adminService', () => ({
  adminService: {
    getUsers: vi.fn(),
    deleteUser: vi.fn(),
    getErrorLogs: vi.fn(),
  },
}));

const CURRENT_ADMIN: UserDto = {
  id: 'admin-1',
  name: 'Alice Admin',
  email: 'admin@forizi.com.br',
  secondaryEmail: null,
  hasPassword: true,
  googleLinked: false,
  googleEmail: null,
  rules: 1,
  createdAt: '2026-12-01T10:00:00.000Z',
  lastLoginAt: '2026-12-10T09:00:00.000Z',
};

const SAMPLE_USERS: AdminUserDto[] = [
  {
    id: 'admin-1',
    name: 'Alice Admin',
    email: 'admin@forizi.com.br',
    rules: 1,
    createdAt: '2026-12-01T10:00:00.000Z',
    lastLoginAt: '2026-12-10T09:00:00.000Z',
  },
  {
    id: 'user-2',
    name: 'Bruno Costa',
    email: 'bruno@example.com',
    rules: 0,
    createdAt: '2026-12-02T14:30:00.000Z',
    lastLoginAt: null,
  },
];

const SAMPLE_LOGS: AdminErrorLogDto[] = [
  {
    id: 'err-12345678-aaaa',
    userId: 'user-2',
    userEmail: 'bruno@example.com',
    method: 'PUT',
    path: '/api/sessions/2026-12-10',
    statusCode: 500,
    errorCode: 'INTERNAL_SERVER_ERROR',
    message: 'Database timeout while saving session',
    stackTrace: 'Error: Database timeout\n    at Object.<anonymous> (index.ts:10:5)',
    requestContext: { body: { eventKey: 'end' } },
    createdAt: '2026-12-10T11:20:30.000Z',
  },
  {
    id: 'err-87654321-bbbb',
    userId: null,
    userEmail: null,
    method: 'POST',
    path: '/api/auth/login',
    statusCode: 401,
    errorCode: 'AUTH_INVALID_CREDENTIALS',
    message: 'Invalid email or password',
    stackTrace: null,
    requestContext: null,
    createdAt: '2026-12-10T10:00:00.000Z',
  },
];

function installMemoryStorage(): Storage {
  const store = new Map<string, string>();
  const storage: Storage = {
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

  vi.stubGlobal('localStorage', storage);
  Object.defineProperty(window, 'localStorage', { configurable: true, value: storage });
  return storage;
}

function renderAdminPage(locale: SupportedLocale = 'en-US') {
  const storage = installMemoryStorage();
  storage.setItem(LOCALE_STORAGE_KEY, locale);

  const authValue: AuthContextValue = {
    user: CURRENT_ADMIN,
    loading: false,
    login: vi.fn(),
    loginWithGoogle: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    setAuthenticatedUser: vi.fn(),
    refreshUser: vi.fn(),
  };

  return render(
    <I18nProvider>
      <PreferencesProvider>
        <NotificationProvider>
          <LoadingProvider>
            <AuthContext.Provider value={authValue}>
              <AdminPage />
            </AuthContext.Provider>
          </LoadingProvider>
        </NotificationProvider>
      </PreferencesProvider>
    </I18nProvider>,
  );
}

describe('AdminPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(adminService.getUsers).mockResolvedValue(SAMPLE_USERS);
    vi.mocked(adminService.deleteUser).mockResolvedValue(undefined);
    vi.mocked(adminService.getErrorLogs).mockResolvedValue(SAMPLE_LOGS);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('should load and display users with role badges, You indicator, and self-delete protection', async () => {
    renderAdminPage('en-US');

    expect(await screen.findByText('Alice Admin')).toBeInTheDocument();
    expect(screen.getByText('Bruno Costa')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(screen.getByText('Never logged in')).toBeInTheDocument();
    expect(screen.getByText('User')).toBeInTheDocument();

    const deleteSelfButton = screen.getByRole('button', { name: 'Delete user Alice Admin' });
    const deleteOtherButton = screen.getByRole('button', { name: 'Delete user Bruno Costa' });

    expect(deleteSelfButton).toBeDisabled();
    expect(deleteOtherButton).toBeEnabled();
  });

  it('should require confirmation word to delete a user and update the list', async () => {
    const user = userEvent.setup();
    renderAdminPage('en-US');

    await screen.findByText('Bruno Costa');
    await user.click(screen.getByRole('button', { name: 'Delete user Bruno Costa' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Bruno Costa \(bruno@example\.com\)/)).toBeInTheDocument();

    const confirmDeleteButton = within(dialog).getByRole('button', { name: 'Delete user' });
    expect(confirmDeleteButton).toBeDisabled();

    const confirmInput = within(dialog).getByLabelText(/Type "confirm" below/i);
    await user.type(confirmInput, 'wrong');
    expect(confirmDeleteButton).toBeDisabled();

    await user.clear(confirmInput);
    await user.type(confirmInput, 'confirm');
    expect(confirmDeleteButton).toBeEnabled();

    await user.click(confirmDeleteButton);

    await waitFor(() => {
      expect(adminService.deleteUser).toHaveBeenCalledWith('user-2', 'confirm');
    });

    expect(screen.getByText('User deleted.')).toBeInTheDocument();
    expect(screen.queryByText('Bruno Costa')).not.toBeInTheDocument();
  });

  it('should switch to Error Logs tab, load logs, expand details, and filter/clear by date', async () => {
    const user = userEvent.setup();
    renderAdminPage('en-US');

    await screen.findByText('Alice Admin');

    const logsTab = screen.getByRole('tab', { name: 'Error Logs' });
    await user.click(logsTab);

    expect(logsTab).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Database timeout while saving session')).toBeInTheDocument();
    expect(screen.getByText('Anonymous')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show details' }));
    expect(screen.getByText('Request Context')).toBeInTheDocument();
    expect(screen.getByText('Stack Trace')).toBeInTheDocument();

    const dateInput = screen.getByLabelText('Date');
    fireEvent.change(dateInput, { target: { value: '2026-12-10' } });

    await user.click(screen.getByRole('button', { name: 'Filter' }));

    const expectedFrom = new Date(2026, 11, 10, 0, 0, 0, 0).toISOString();
    const expectedTo = new Date(2026, 11, 10, 23, 59, 59, 999).toISOString();

    await waitFor(() => {
      expect(adminService.getErrorLogs).toHaveBeenLastCalledWith({
        date: '2026-12-10',
        from: expectedFrom,
        to: expectedTo,
      });
    });

    await user.click(screen.getByRole('button', { name: 'Clear' }));

    await waitFor(() => {
      expect(adminService.getErrorLogs).toHaveBeenLastCalledWith(undefined);
    });
    expect(dateInput).toHaveValue('');
  });

  it('should copy error report to clipboard and show fallback notification when clipboard fails', async () => {
    const user = userEvent.setup();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    renderAdminPage('en-US');
    await screen.findByText('Alice Admin');
    await user.click(screen.getByRole('tab', { name: 'Error Logs' }));
    await screen.findByText('Database timeout while saving session');

    await user.click(screen.getByRole('button', { name: 'Copy error err-12345678-aaaa' }));

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
    expect(writeTextMock.mock.calls[0][0]).toContain('# Error Diagnostic Report');
    expect(writeTextMock.mock.calls[0][0]).toContain('Database timeout while saving session');
    expect(screen.getByText('Error copied.')).toBeInTheDocument();

    writeTextMock.mockRejectedValueOnce(new Error('Permission denied'));
    await user.click(screen.getByRole('button', { name: 'Copy error err-87654321-bbbb' }));

    expect(await screen.findByText('Unable to copy error.')).toBeInTheDocument();
  });

  it('should download error log as .md and .json files', async () => {
    const user = userEvent.setup();
    const downloadSpy = vi
      .spyOn(errorLogExport, 'downloadTextFile')
      .mockImplementation(() => undefined);

    renderAdminPage('en-US');
    await screen.findByText('Alice Admin');
    await user.click(screen.getByRole('tab', { name: 'Error Logs' }));
    await screen.findByText('Database timeout while saving session');

    await user.click(
      screen.getByRole('button', { name: 'Download Markdown report for error err-12345678-aaaa' }),
    );

    expect(downloadSpy).toHaveBeenCalledWith(
      'error-log-err-1234.md',
      expect.stringContaining('# Error Diagnostic Report'),
      'text/markdown;charset=utf-8',
    );
    expect(screen.getByText('Markdown log exported.')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Download JSON report for error err-12345678-aaaa' }),
    );

    expect(downloadSpy).toHaveBeenCalledWith(
      'error-log-err-1234.json',
      expect.stringContaining('"id": "err-12345678-aaaa"'),
      'application/json;charset=utf-8',
    );
    expect(screen.getByText('JSON log exported.')).toBeInTheDocument();
  });
});
