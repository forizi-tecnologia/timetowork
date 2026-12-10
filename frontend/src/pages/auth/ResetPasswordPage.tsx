import { ShieldAlert } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthLayout } from '@/components/auth/AuthLayout';
import {
  getConfirmPasswordErrorMessage,
  getPasswordErrorMessage,
} from '@/components/auth/authFormErrors';
import { PasswordRulesChecklist } from '@/components/auth/PasswordRulesChecklist';
import { Button, LoadingSpinner, PasswordInput } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useI18n } from '@/hooks/useI18n';
import { useLoading } from '@/hooks/useLoading';
import { useNotification } from '@/hooks/useNotification';
import { authService } from '@/services/authService';
import { PASSWORD_MAX_LENGTH } from '@/utils/authValidation';

type TokenState = 'validating' | 'invalid' | 'ready';

interface ResetFieldErrors {
  password?: string;
  confirmPassword?: string;
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token')?.trim() ?? '';

  const [tokenState, setTokenState] = useState<TokenState>(token ? 'validating' : 'invalid');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<ResetFieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const { setAuthenticatedUser } = useAuth();
  const { t, translateApiError } = useI18n();
  const { showLoading, hideLoading } = useLoading();
  const notification = useNotification();
  const navigate = useNavigate();

  useEffect(() => {
    if (!token) {
      setTokenState('invalid');
      return;
    }

    let active = true;
    setTokenState('validating');

    async function verifyToken() {
      try {
        const result = await authService.validateResetToken(token);

        if (active) setTokenState(result.valid ? 'ready' : 'invalid');
      } catch {
        if (active) setTokenState('invalid');
      }
    }

    void verifyToken();

    return () => {
      active = false;
    };
  }, [token]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting || tokenState !== 'ready') return;

    const nextErrors: ResetFieldErrors = {
      password: getPasswordErrorMessage(password, t.auth.validation),
      confirmPassword: getConfirmPasswordErrorMessage(password, confirmPassword, t.auth.validation),
    };

    if (nextErrors.password || nextErrors.confirmPassword) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    showLoading(t.auth.resetPassword.submittingMessage);

    try {
      const user = await authService.resetPassword({ token, password, confirmPassword });
      setAuthenticatedUser(user);
      notification.success(t.auth.resetPassword.successMessage);
      navigate('/tracking', { replace: true });
    } catch (error) {
      notification.error(
        t.auth.resetPassword.errorTitle,
        translateApiError(error, t.errors.INTERNAL_SERVER_ERROR),
      );
    } finally {
      hideLoading();
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title={t.auth.resetPassword.title}
      subtitle={t.auth.resetPassword.subtitle}
      footer={
        <Link
          to="/login"
          className="text-sm font-semibold text-sky-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-sky-400"
        >
          {t.auth.resetPassword.backToLogin}
        </Link>
      }
    >
      {tokenState === 'validating' && (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <LoadingSpinner size="lg" label={t.auth.resetPassword.validatingMessage} />
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {t.auth.resetPassword.validatingMessage}
          </p>
        </div>
      )}

      {tokenState === 'invalid' && (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.auth.resetPassword.invalidTokenTitle}
          </h2>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {t.auth.resetPassword.invalidTokenDescription}
          </p>
          <Link to="/forgot-password" className="block pt-1">
            <Button variant="primary" size="md" className="w-full">
              {t.auth.resetPassword.requestNewLinkButton}
            </Button>
          </Link>
        </div>
      )}

      {tokenState === 'ready' && (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-2.5">
            <PasswordInput
              name="password"
              label={t.auth.resetPassword.passwordLabel}
              placeholder={t.auth.resetPassword.passwordPlaceholder}
              value={password}
              onChange={e => {
                setPassword(e.target.value);

                if (errors.password) setErrors(prev => ({ ...prev, password: undefined }));
              }}
              error={errors.password}
              autoComplete="new-password"
              maxLength={PASSWORD_MAX_LENGTH}
              required
              disabled={submitting}
            />

            <PasswordRulesChecklist password={password} />
          </div>

          <PasswordInput
            name="confirmPassword"
            label={t.auth.resetPassword.confirmPasswordLabel}
            placeholder={t.auth.resetPassword.confirmPasswordPlaceholder}
            value={confirmPassword}
            onChange={e => {
              setConfirmPassword(e.target.value);

              if (errors.confirmPassword)
                setErrors(prev => ({ ...prev, confirmPassword: undefined }));
            }}
            error={errors.confirmPassword}
            autoComplete="new-password"
            maxLength={PASSWORD_MAX_LENGTH}
            required
            disabled={submitting}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={submitting}
            disabled={submitting}
            className="w-full"
          >
            {t.auth.resetPassword.submitButton}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
