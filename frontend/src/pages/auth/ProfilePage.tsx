import { useEffect, useId, useState, type FormEvent } from 'react';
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
  Input,
  Modal,
  PasswordInput,
} from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useI18n } from '@/hooks/useI18n';
import { useLoading } from '@/hooks/useLoading';
import { useNotification } from '@/hooks/useNotification';
import { interpolate } from '@/locales';
import { authService } from '@/services/authService';
import { NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH } from '@/utils/authValidation';

interface PasswordFieldErrors {
  password?: string;
  confirmPassword?: string;
}

export function ProfilePage() {
  const { user, setAuthenticatedUser } = useAuth();
  const { t, translateApiError } = useI18n();
  const { showLoading, hideLoading } = useLoading();
  const notification = useNotification();
  const navigate = useNavigate();
  const deleteFormId = useId();

  const [name, setName] = useState(user?.name ?? '');
  const [nameError, setNameError] = useState<string | undefined>();
  const [savingName, setSavingName] = useState(false);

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
      notification.success(t.profile.passwordSection.successMessage);
    } catch (error) {
      notification.error(
        t.profile.passwordSection.errorTitle,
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

      <form onSubmit={handleChangePassword} noValidate>
        <Card>
          <CardHeader>
            <CardTitle>{t.profile.passwordSection.title}</CardTitle>
            <CardDescription>{t.profile.passwordSection.description}</CardDescription>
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
              {t.profile.passwordSection.saveButton}
            </Button>
          </CardFooter>
        </Card>
      </form>

      <Card className="border-rose-200 dark:border-rose-500/30">
        <CardHeader>
          <CardTitle className="text-rose-700 dark:text-rose-400">
            {t.profile.deleteSection.title}
          </CardTitle>
          <CardDescription>{t.profile.deleteSection.description}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="danger" onClick={handleOpenDeleteModal}>
            {t.profile.deleteSection.openModalButton}
          </Button>
        </CardContent>
      </Card>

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
