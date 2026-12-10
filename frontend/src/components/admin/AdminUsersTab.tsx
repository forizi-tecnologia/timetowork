import { Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Modal,
} from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useI18n } from '@/hooks/useI18n';
import { useLoading } from '@/hooks/useLoading';
import { useNotification } from '@/hooks/useNotification';
import { usePreferences, type TimeFormat } from '@/hooks/usePreferences';
import { interpolate } from '@/locales';
import { adminService } from '@/services/adminService';
import type { AdminUserDto } from '@/types/admin';
import type { SupportedLocale } from '@/types/auth';

const ADMIN_RULE = 1;

function formatUserTimestamp(
  isoTimestamp: string,
  locale: SupportedLocale,
  timeFormat: TimeFormat,
): string {
  const date = new Date(isoTimestamp);

  if (Number.isNaN(date.getTime())) return isoTimestamp;

  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: timeFormat === '12h',
  }).format(date);
}

export function AdminUsersTab() {
  const { user: currentUser } = useAuth();
  const { locale, t, translateApiError } = useI18n();
  const { timeFormat } = usePreferences();
  const { showLoading, hideLoading } = useLoading();
  const notification = useNotification();
  const deleteFormId = useId();
  const i18nRef = useRef({ t, translateApiError });

  useEffect(() => {
    i18nRef.current = { t, translateApiError };
  }, [t, translateApiError]);

  const [users, setUsers] = useState<AdminUserDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState<AdminUserDto | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleteError, setDeleteError] = useState<string | undefined>();
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadUsers(): Promise<void> {
      const { t: dict, translateApiError: translateError } = i18nRef.current;
      setLoading(true);
      showLoading(dict.admin.users.loadingMessage);

      try {
        const list = await adminService.getUsers();

        if (!active) return;

        setUsers(list);
      } catch (error) {
        if (!active) return;

        setUsers([]);
        notification.error(
          dict.admin.users.loadErrorTitle,
          translateError(error, dict.errors.INTERNAL_SERVER_ERROR),
        );
      } finally {
        hideLoading();

        if (active) setLoading(false);
      }
    }

    void loadUsers();

    return () => {
      active = false;
    };
  }, [showLoading, hideLoading, notification]);

  const confirmWord = t.admin.users.deleteModal.confirmWord;
  const confirmPrompt = interpolate(t.admin.users.deleteModal.confirmPrompt, { word: confirmWord });
  const canConfirmDelete =
    deleteConfirmation.trim().toLowerCase() === confirmWord.toLowerCase();

  const modalWarning = selectedUser
    ? interpolate(t.admin.users.deleteModal.warning, {
        name: selectedUser.name,
        email: selectedUser.email,
      })
    : '';

  function handleOpenDeleteModal(targetUser: AdminUserDto): void {
    setSelectedUser(targetUser);
    setDeleteConfirmation('');
    setDeleteError(undefined);
  }

  function handleCloseDeleteModal(): void {
    if (deleting) return;

    setSelectedUser(null);
    setDeleteConfirmation('');
    setDeleteError(undefined);
  }

  async function handleConfirmDelete(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (!selectedUser || deleting) return;

    if (!canConfirmDelete) {
      setDeleteError(
        interpolate(t.admin.users.deleteModal.confirmMismatchError, { word: confirmWord }),
      );
      return;
    }

    setDeleteError(undefined);
    setDeleting(true);
    showLoading(t.admin.users.deleteModal.deletingMessage);

    try {
      await adminService.deleteUser(selectedUser.id, deleteConfirmation.trim());
      setUsers(prev => prev.filter(item => item.id !== selectedUser.id));
      setSelectedUser(null);
      setDeleteConfirmation('');
      notification.success(t.admin.users.deleteModal.successMessage);
    } catch (error) {
      notification.error(
        t.admin.users.deleteModal.errorTitle,
        translateApiError(error, t.errors.INTERNAL_SERVER_ERROR),
      );
    } finally {
      hideLoading();
      setDeleting(false);
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t.admin.users.title}</CardTitle>
          <CardDescription>{t.admin.users.description}</CardDescription>
        </CardHeader>
        <CardContent>
          {!loading && users.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.admin.users.emptyMessage}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="pb-3 pr-4">{t.admin.users.columns.name}</th>
                    <th className="pb-3 pr-4">{t.admin.users.columns.email}</th>
                    <th className="pb-3 pr-4">{t.admin.users.columns.role}</th>
                    <th className="pb-3 pr-4">{t.admin.users.columns.createdAt}</th>
                    <th className="pb-3 pr-4">{t.admin.users.columns.lastLoginAt}</th>
                    <th className="pb-3 text-right">{t.admin.users.columns.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {users.map(item => {
                    const isCurrentUser = item.id === currentUser?.id;
                    const isAdmin = item.rules === ADMIN_RULE;
                    const roleLabel = isAdmin
                      ? t.admin.users.roles.admin
                      : t.admin.users.roles.user;
                    const roleClass = isAdmin
                      ? 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30'
                      : 'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-obsidian-800 dark:text-slate-300 dark:ring-slate-700';

                    return (
                      <tr key={item.id} className="align-middle">
                        <td className="py-3 pr-4 font-medium text-slate-900 dark:text-slate-100">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{item.name}</span>
                            {isCurrentUser && (
                              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30">
                                {t.admin.users.youBadge}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">{item.email}</td>
                        <td className="py-3 pr-4">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${roleClass}`}
                          >
                            {roleLabel}
                          </span>
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {formatUserTimestamp(item.createdAt, locale, timeFormat)}
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {item.lastLoginAt
                            ? formatUserTimestamp(item.lastLoginAt, locale, timeFormat)
                            : t.admin.users.neverLoggedIn}
                        </td>
                        <td className="py-3 text-right">
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={isCurrentUser}
                            aria-label={interpolate(t.admin.users.deleteAriaLabel, {
                              name: item.name,
                            })}
                            onClick={() => handleOpenDeleteModal(item)}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t.admin.users.deleteButton}</span>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={selectedUser !== null}
        title={t.admin.users.deleteModal.title}
        onClose={handleCloseDeleteModal}
        saving={deleting}
        footer={
          <>
            <Button variant="secondary" onClick={handleCloseDeleteModal} disabled={deleting}>
              {t.common.cancel}
            </Button>
            <Button
              type="submit"
              form={deleteFormId}
              variant="danger"
              loading={deleting}
              disabled={!canConfirmDelete || deleting}
            >
              {t.admin.users.deleteModal.confirmButton}
            </Button>
          </>
        }
      >
        <form id={deleteFormId} onSubmit={handleConfirmDelete} noValidate className="space-y-4">
          <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm leading-relaxed text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            {modalWarning}
          </p>

          <Input
            name="deleteUserConfirmation"
            label={confirmPrompt}
            placeholder={t.admin.users.deleteModal.confirmPlaceholder}
            value={deleteConfirmation}
            onChange={e => {
              setDeleteConfirmation(e.target.value);

              if (deleteError) setDeleteError(undefined);
            }}
            error={deleteError}
            autoComplete="off"
            required
            disabled={deleting}
          />
        </form>
      </Modal>
    </>
  );
}
