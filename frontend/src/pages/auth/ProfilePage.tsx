import { FileText, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getConfirmPasswordErrorMessage,
  getNameErrorMessage,
  getPasswordErrorMessage,
} from '@/components/auth/authFormErrors';
import { PasswordRulesChecklist } from '@/components/auth/PasswordRulesChecklist';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Input,
  Modal,
  PasswordInput,
} from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useGoogleIdentity } from '@/hooks/useGoogleIdentity';
import { useI18n } from '@/hooks/useI18n';
import { useLoading } from '@/hooks/useLoading';
import { useNotification } from '@/hooks/useNotification';
import { interpolate } from '@/locales';
import { authService } from '@/services/authService';
import type { GoogleLinkPreviewResponse } from '@/types/auth';
import { NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH } from '@/utils/authValidation';

interface PasswordFieldErrors {
  password?: string;
  confirmPassword?: string;
}

interface PendingGoogleLink {
  credential: string;
  preview: GoogleLinkPreviewResponse;
}

export function ProfilePage() {
  const { user, setAuthenticatedUser } = useAuth();
  const { locale, t, translateApiError } = useI18n();
  const { showLoading, hideLoading } = useLoading();
  const notification = useNotification();
  const navigate = useNavigate();
  const deleteFormId = useId();
  const googleContainerRef = useRef<HTMLDivElement | null>(null);

  const [name, setName] = useState(user?.name ?? '');
  const [nameError, setNameError] = useState<string | undefined>();
  const [savingName, setSavingName] = useState(false);

  const [pendingGoogleLink, setPendingGoogleLink] = useState<PendingGoogleLink | null>(null);
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const [unlinkModalOpen, setUnlinkModalOpen] = useState(false);
  const [unlinkingGoogle, setUnlinkingGoogle] = useState(false);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<PasswordFieldErrors>({});
  const [savingPassword, setSavingPassword] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleteError, setDeleteError] = useState<string | undefined>();
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (user?.name !== undefined) setName(user.name);
  }, [user?.name]);

  const googleLinked = Boolean(user?.googleLinked);
  const passwordRequired = user ? !user.hasPassword : false;
  const passwordCopy = passwordRequired ? t.profile.setPasswordSection : t.profile.passwordSection;

  const handleGoogleLinkCredential = useCallback(
    async (credential: string) => {
      if (linkingGoogle) return;

      setLinkingGoogle(true);
      showLoading(t.profile.googleSection.checkingMessage);

      try {
        const preview = await authService.previewGoogleLink(credential);

        if (preview.emailWillChange) {
          setPendingGoogleLink({ credential, preview });
          return;
        }

        const updated = await authService.linkGoogle({ credential, locale });
        setAuthenticatedUser(updated);
        notification.success(t.profile.googleSection.linkSuccess);
      } finally {
        hideLoading();
        setLinkingGoogle(false);
      }
    },
    [
      linkingGoogle,
      showLoading,
      t.profile.googleSection.checkingMessage,
      t.profile.googleSection.linkSuccess,
      locale,
      setAuthenticatedUser,
      notification,
      hideLoading,
    ],
  );

  const handleGoogleLinkError = useCallback(
    (error: unknown) => {
      notification.error(
        t.profile.googleSection.linkErrorTitle,
        translateApiError(error, t.errors.INTERNAL_SERVER_ERROR),
      );
    },
    [
      notification,
      t.profile.googleSection.linkErrorTitle,
      t.errors.INTERNAL_SERVER_ERROR,
      translateApiError,
    ],
  );

  const {
    available: googleAvailable,
    unavailable: googleUnavailable,
    refreshNonce,
  } = useGoogleIdentity({
    containerRef: googleContainerRef,
    onCredential: handleGoogleLinkCredential,
    onError: handleGoogleLinkError,
    reportErrorImmediately: true,
    enabled: !googleLinked,
  });

  const confirmWord = t.profile.deleteSection.confirmWord;
  const confirmPrompt = interpolate(t.profile.deleteSection.confirmPrompt, { word: confirmWord });
  const canConfirmDelete =
    deleteConfirmation.trim().toLowerCase() === confirmWord.toLowerCase();

  async function handleSaveName(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (savingName) return;

    const validationError = getNameErrorMessage(name, t.auth.validation);

    if (validationError) {
      setNameError(validationError);
      return;
    }

    setNameError(undefined);
    setSavingName(true);

    try {
      const updated = await authService.updateProfile({ name: name.trim() });
      setAuthenticatedUser(updated);
      notification.success(t.profile.nameSection.successMessage);
    } catch (error) {
      notification.error(
        t.profile.nameSection.errorTitle,
        translateApiError(error, t.errors.INTERNAL_SERVER_ERROR),
      );
    } finally {
      setSavingName(false);
    }
  }

  async function handleConfirmGoogleLink(): Promise<void> {
    if (!pendingGoogleLink || linkingGoogle) return;

    setLinkingGoogle(true);
    showLoading(t.profile.googleSection.linkingMessage);

    try {
      const updated = await authService.linkGoogle({
        credential: pendingGoogleLink.credential,
        locale,
      });
      setAuthenticatedUser(updated);
      setPendingGoogleLink(null);
      notification.success(t.profile.googleSection.linkSuccess);
    } catch (error) {
      setPendingGoogleLink(null);
      void refreshNonce().catch(() => undefined);
      notification.error(
        t.profile.googleSection.linkErrorTitle,
        translateApiError(error, t.errors.INTERNAL_SERVER_ERROR),
      );
    } finally {
      hideLoading();
      setLinkingGoogle(false);
    }
  }

  function handleCancelGoogleLink(): void {
    if (linkingGoogle) return;

    setPendingGoogleLink(null);
    void refreshNonce().catch(() => undefined);
  }

  function handleOpenUnlinkModal(): void {
    if (!user?.hasPassword) {
      notification.warning(
        t.profile.googleSection.unlinkErrorTitle,
        t.profile.googleSection.passwordRequiredWarning,
      );
      return;
    }

    setUnlinkModalOpen(true);
  }

  async function handleConfirmUnlinkGoogle(): Promise<void> {
    if (unlinkingGoogle) return;

    setUnlinkingGoogle(true);
    showLoading(t.profile.googleSection.unlinkingMessage);

    try {
      const updated = await authService.unlinkGoogle({ locale });
      setAuthenticatedUser(updated);
      setUnlinkModalOpen(false);
      notification.success(t.profile.googleSection.unlinkSuccess);
    } catch (error) {
      notification.error(
        t.profile.googleSection.unlinkErrorTitle,
        translateApiError(error, t.errors.INTERNAL_SERVER_ERROR),
      );
    } finally {
      hideLoading();
      setUnlinkingGoogle(false);
    }
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (savingPassword) return;

    const nextErrors: PasswordFieldErrors = {
      password: getPasswordErrorMessage(password, t.auth.validation),
      confirmPassword: getConfirmPasswordErrorMessage(password, confirmPassword, t.auth.validation),
    };

    if (nextErrors.password || nextErrors.confirmPassword) {
      setPasswordErrors(nextErrors);
      return;
    }

    setPasswordErrors({});
    setSavingPassword(true);

    try {
      const updated = await authService.changePassword({ password, confirmPassword });
      setAuthenticatedUser(updated);
      setPassword('');
      setConfirmPassword('');
      notification.success(passwordCopy.successMessage);
    } catch (error) {
      notification.error(
        passwordCopy.errorTitle,
        translateApiError(error, t.errors.INTERNAL_SERVER_ERROR),
      );
    } finally {
      setSavingPassword(false);
    }
  }

  function handleOpenDeleteModal(): void {
    setDeleteConfirmation('');
    setDeleteError(undefined);
    setDeleteModalOpen(true);
  }

  function handleCloseDeleteModal(): void {
    if (deleting) return;

    setDeleteModalOpen(false);
    setDeleteConfirmation('');
    setDeleteError(undefined);
  }

  async function handleDeleteAccount(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (deleting) return;

    if (!canConfirmDelete) {
      setDeleteError(
        interpolate(t.profile.deleteSection.confirmMismatchError, { word: confirmWord }),
      );
      return;
    }

    setDeleteError(undefined);
    setDeleting(true);
    showLoading(t.profile.deleteSection.deletingMessage);

    try {
      await authService.deleteAccount({ confirmation: deleteConfirmation.trim() });
      setDeleteModalOpen(false);
      setAuthenticatedUser(null);
      notification.success(t.profile.deleteSection.successMessage);
      navigate('/', { replace: true });
    } catch (error) {
      notification.error(
        t.profile.deleteSection.errorTitle,
        translateApiError(error, t.errors.INTERNAL_SERVER_ERROR),
      );
    } finally {
      hideLoading();
      setDeleting(false);
    }
  }

  const linkConfirmMessage = pendingGoogleLink
    ? interpolate(t.profile.googleSection.confirmLinkMessage, {
        googleEmail: pendingGoogleLink.preview.googleEmail,
        currentEmail: pendingGoogleLink.preview.currentEmail,
      })
    : '';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {t.profile.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.profile.subtitle}</p>
      </div>

      <form onSubmit={handleSaveName} noValidate>
        <Card>
          <CardHeader>
            <CardTitle>{t.profile.nameSection.title}</CardTitle>
            <CardDescription>{t.profile.nameSection.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              name="email"
              type="email"
              label={t.profile.nameSection.emailLabel}
              value={user?.email ?? ''}
              disabled
            />
            {user?.secondaryEmail && (
              <Input
                name="secondaryEmail"
                type="email"
                label={t.profile.nameSection.secondaryEmailLabel}
                value={user.secondaryEmail}
                helperText={t.profile.nameSection.secondaryEmailHint}
                disabled
              />
            )}
            <Input
              name="name"
              label={t.profile.nameSection.nameLabel}
              placeholder={t.profile.nameSection.namePlaceholder}
              value={name}
              onChange={e => {
                setName(e.target.value);

                if (nameError) setNameError(undefined);
              }}
              error={nameError}
              autoComplete="name"
              maxLength={NAME_MAX_LENGTH}
              required
              disabled={savingName}
            />
          </CardContent>
          <CardFooter>
            <Button type="submit" variant="primary" loading={savingName} disabled={savingName}>
              {t.profile.nameSection.saveButton}
            </Button>
          </CardFooter>
        </Card>
      </form>

      {(googleLinked || googleAvailable) && (
        <Card>
          <CardHeader>
            <CardTitle>{t.profile.googleSection.title}</CardTitle>
            <CardDescription>{t.profile.googleSection.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {googleLinked ? (
              <>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-700 dark:bg-obsidian-800/60">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {t.profile.googleSection.connectedLabel}
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {user?.googleEmail ?? user?.email}
                  </p>
                </div>

                {passwordRequired && (
                  <p
                    role="note"
                    className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
                  >
                    {t.profile.googleSection.passwordRequiredHint}
                  </p>
                )}

                <div>
                  <Button
                    type="button"
                    variant="danger"
                    onClick={handleOpenUnlinkModal}
                    loading={unlinkingGoogle}
                    disabled={unlinkingGoogle}
                  >
                    {t.profile.googleSection.disconnectButton}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {t.profile.googleSection.connectHint}
                </p>

                {googleUnavailable ? (
                  <p
                    role="status"
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-obsidian-800/70 dark:text-slate-300"
                  >
                    {t.auth.google.unavailable}
                  </p>
                ) : (
                  <div
                    aria-busy={linkingGoogle}
                    className={linkingGoogle ? 'pointer-events-none opacity-60' : undefined}
                  >
                    <div
                      ref={googleContainerRef}
                      data-testid="profile-google-link-button"
                      className="google-gsi-container flex min-h-[44px] items-center justify-start [color-scheme:light]"
                    />
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      <form onSubmit={handleChangePassword} noValidate>
        <Card>
          <CardHeader>
            <CardTitle>{passwordCopy.title}</CardTitle>
            <CardDescription>{passwordCopy.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2.5">
              <PasswordInput
                name="password"
                label={t.profile.passwordSection.passwordLabel}
                placeholder={t.profile.passwordSection.passwordPlaceholder}
                value={password}
                onChange={e => {
                  setPassword(e.target.value);

                  if (passwordErrors.password)
                    setPasswordErrors(prev => ({ ...prev, password: undefined }));
                }}
                error={passwordErrors.password}
                autoComplete="new-password"
                maxLength={PASSWORD_MAX_LENGTH}
                required
                disabled={savingPassword}
              />

              <PasswordRulesChecklist password={password} />
            </div>

            <PasswordInput
              name="confirmPassword"
              label={t.profile.passwordSection.confirmPasswordLabel}
              placeholder={t.profile.passwordSection.confirmPasswordPlaceholder}
              value={confirmPassword}
              onChange={e => {
                setConfirmPassword(e.target.value);

                if (passwordErrors.confirmPassword)
                  setPasswordErrors(prev => ({ ...prev, confirmPassword: undefined }));
              }}
              error={passwordErrors.confirmPassword}
              autoComplete="new-password"
              maxLength={PASSWORD_MAX_LENGTH}
              required
              disabled={savingPassword}
            />
          </CardContent>
          <CardFooter>
            <Button
              type="submit"
              variant="primary"
              loading={savingPassword}
              disabled={savingPassword}
            >
              {passwordCopy.saveButton}
            </Button>
          </CardFooter>
        </Card>
      </form>

      <Card>
        <CardHeader>
          <CardTitle>{t.profile.legalSection.title}</CardTitle>
          <CardDescription>{t.profile.legalSection.description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2.5 sm:gap-3">
          <Button
            type="button"
            variant="secondary"
            className="flex-auto px-3 text-xs sm:flex-none sm:px-4 sm:text-sm"
            onClick={() => navigate('/terms')}
          >
            <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.profile.legalSection.termsButton}</span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="flex-auto px-3 text-xs sm:flex-none sm:px-4 sm:text-sm"
            onClick={() => navigate('/privacy')}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.profile.legalSection.privacyButton}</span>
          </Button>
        </CardContent>
      </Card>

      <Card className="border-rose-200 dark:border-rose-500/30">
        <CardHeader>
          <CardTitle className="text-rose-700 dark:text-rose-400">
            {t.profile.deleteSection.title}
          </CardTitle>
          <CardDescription>{t.profile.deleteSection.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <button
            type="button"
            onClick={handleOpenDeleteModal}
            className="inline-flex items-center rounded-sm text-sm font-medium text-rose-600 underline-offset-4 transition-colors hover:text-rose-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 dark:text-rose-400 dark:hover:text-rose-300"
          >
            {t.profile.deleteSection.openModalButton}
          </button>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(pendingGoogleLink)}
        title={t.profile.googleSection.confirmLinkTitle}
        message={linkConfirmMessage}
        confirmLabel={t.profile.googleSection.confirmLinkButton}
        confirmVariant="primary"
        loading={linkingGoogle}
        onConfirm={handleConfirmGoogleLink}
        onCancel={handleCancelGoogleLink}
      />

      <ConfirmDialog
        open={unlinkModalOpen}
        title={t.profile.googleSection.confirmUnlinkTitle}
        message={t.profile.googleSection.confirmUnlinkMessage}
        confirmLabel={t.profile.googleSection.confirmUnlinkButton}
        confirmVariant="danger"
        loading={unlinkingGoogle}
        onConfirm={handleConfirmUnlinkGoogle}
        onCancel={() => {
          if (!unlinkingGoogle) setUnlinkModalOpen(false);
        }}
      />

      <Modal
        open={deleteModalOpen}
        title={t.profile.deleteSection.modalTitle}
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
              {t.profile.deleteSection.confirmButton}
            </Button>
          </>
        }
      >
        <form id={deleteFormId} onSubmit={handleDeleteAccount} noValidate className="space-y-4">
          <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm leading-relaxed text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            {t.profile.deleteSection.modalWarning}
          </p>

          <Input
            name="deleteConfirmation"
            label={confirmPrompt}
            placeholder={t.profile.deleteSection.confirmPlaceholder}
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
    </div>
  );
}
