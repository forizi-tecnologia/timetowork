import { useCallback, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { getEmailErrorMessage } from '@/components/auth/authFormErrors';
import { GoogleSignInSection } from '@/components/auth/GoogleSignInSection';
import { Button, EmailInput, PasswordInput } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useI18n } from '@/hooks/useI18n';
import { useLoading } from '@/hooks/useLoading';
import { useNotification } from '@/hooks/useNotification';

interface LoginFieldErrors {
  email?: string;
  password?: string;
}

function getSafeRedirectTarget(state: unknown): string {
  if (!state || typeof state !== 'object') return '/tracking';

  const from = (state as { from?: unknown }).from;

  if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//'))
    return from;

  return '/tracking';
}

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<LoginFieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const { login, loginWithGoogle } = useAuth();
  const { locale, t, translateApiError } = useI18n();
  const { showLoading, hideLoading } = useLoading();
  const notification = useNotification();
  const navigate = useNavigate();
  const location = useLocation();

  const redirectTarget = getSafeRedirectTarget(location.state);

  const handleGoogleCredential = useCallback(
    async (credential: string) => {
      if (submitting) return;

      setSubmitting(true);
      showLoading(t.auth.login.submittingMessage);

      try {
        await loginWithGoogle({ credential, locale });
        notification.success(t.auth.login.successMessage);
        navigate(redirectTarget, { replace: true });
      } finally {
        hideLoading();
        setSubmitting(false);
      }
    },
    [
      submitting,
      showLoading,
      t.auth.login.submittingMessage,
      t.auth.login.successMessage,
      loginWithGoogle,
      locale,
      notification,
      navigate,
      redirectTarget,
      hideLoading,
    ],
  );

  const handleGoogleError = useCallback(
    (error: unknown) => {
      notification.error(
        t.auth.login.errorTitle,
        translateApiError(error, t.errors.INTERNAL_SERVER_ERROR),
      );
    },
    [notification, t.auth.login.errorTitle, t.errors.INTERNAL_SERVER_ERROR, translateApiError],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting) return;

    const nextErrors: LoginFieldErrors = {
      email: getEmailErrorMessage(email, t.auth.validation),
      password: password.length === 0 ? t.auth.validation.passwordRequired : undefined,
    };

    if (nextErrors.email || nextErrors.password) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    showLoading(t.auth.login.submittingMessage);

    try {
      await login({ email: email.trim(), password });
      notification.success(t.auth.login.successMessage);
      navigate(redirectTarget, { replace: true });
    } catch (error) {
      notification.error(
        t.auth.login.errorTitle,
        translateApiError(error, t.errors.INTERNAL_SERVER_ERROR),
      );
    } finally {
      hideLoading();
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title={t.auth.login.title}
      subtitle={t.auth.login.subtitle}
      footer={
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {t.auth.login.noAccount}{' '}
          <Link
            to="/register"
            className="font-semibold text-sky-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-sky-400"
          >
            {t.auth.login.createAccountLink}
          </Link>
        </p>
      }
    >
      <GoogleSignInSection
        onCredential={handleGoogleCredential}
        onError={handleGoogleError}
        disabled={submitting}
      />

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <EmailInput
          name="email"
          label={t.auth.login.emailLabel}
          placeholder={t.auth.login.emailPlaceholder}
          value={email}
          onChange={e => {
            setEmail(e.target.value);

            if (errors.email) setErrors(prev => ({ ...prev, email: undefined }));
          }}
          error={errors.email}
          required
          disabled={submitting}
        />

        <div className="space-y-1.5">
          <PasswordInput
            name="password"
            label={t.auth.login.passwordLabel}
            placeholder={t.auth.login.passwordPlaceholder}
            value={password}
            onChange={e => {
              setPassword(e.target.value);

              if (errors.password) setErrors(prev => ({ ...prev, password: undefined }));
            }}
            error={errors.password}
            autoComplete="current-password"
            required
            disabled={submitting}
          />

          <div className="flex justify-end">
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-sky-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-sky-400"
            >
              {t.auth.login.forgotPasswordLink}
            </Link>
          </div>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={submitting}
          disabled={submitting}
          className="w-full"
        >
          {t.auth.login.submitButton}
        </Button>
      </form>
    </AuthLayout>
  );
}
