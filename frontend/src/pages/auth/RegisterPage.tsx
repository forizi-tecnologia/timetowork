import { useCallback, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '@/components/auth/AuthLayout';
import {
  getConfirmPasswordErrorMessage,
  getEmailErrorMessage,
  getNameErrorMessage,
  getPasswordErrorMessage,
} from '@/components/auth/authFormErrors';
import { GoogleSignInSection } from '@/components/auth/GoogleSignInSection';
import { PasswordRulesChecklist } from '@/components/auth/PasswordRulesChecklist';
import { Button, EmailInput, Input, PasswordInput } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useI18n } from '@/hooks/useI18n';
import { useLoading } from '@/hooks/useLoading';
import { useNotification } from '@/hooks/useNotification';
import {
  NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
} from '@/utils/authValidation';

interface RegisterFieldErrors {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  acceptedTerms?: string;
}

const TOKEN_PATTERN = /(\{terms\}|\{privacy\})/;

function renderTermsAgreementLabel(
  template: string,
  termsLabel: string,
  privacyLabel: string,
): ReactNode[] {
  const parts = template.split(TOKEN_PATTERN);

  return parts.map((part, index) => {
    if (part === '{terms}')
      return (
        <Link
          key={`terms-${index}`}
          to="/terms"
          className="font-semibold text-sky-600 underline hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
        >
          {termsLabel}
        </Link>
      );

    if (part === '{privacy}')
      return (
        <Link
          key={`privacy-${index}`}
          to="/privacy"
          className="font-semibold text-sky-600 underline hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
        >
          {privacyLabel}
        </Link>
      );

    return <span key={`text-${index}`}>{part}</span>;
  });
}

export function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [errors, setErrors] = useState<RegisterFieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const { register, loginWithGoogle } = useAuth();
  const { locale, t, translateApiError } = useI18n();
  const { showLoading, hideLoading } = useLoading();
  const notification = useNotification();
  const navigate = useNavigate();

  const handleGoogleCredential = useCallback(
    async (credential: string) => {
      if (submitting) return;

      setSubmitting(true);
      showLoading(t.auth.register.submittingMessage);

      try {
        await loginWithGoogle({ credential, locale });
        notification.success(t.auth.google.signInSuccess);
        navigate('/tracking', { replace: true });
      } finally {
        hideLoading();
        setSubmitting(false);
      }
    },
    [
      submitting,
      showLoading,
      t.auth.register.submittingMessage,
      t.auth.google.signInSuccess,
      loginWithGoogle,
      locale,
      notification,
      navigate,
      hideLoading,
    ],
  );

  const handleGoogleError = useCallback(
    (error: unknown) => {
      notification.error(
        t.auth.register.errorTitle,
        translateApiError(error, t.errors.INTERNAL_SERVER_ERROR),
      );
    },
    [notification, t.auth.register.errorTitle, t.errors.INTERNAL_SERVER_ERROR, translateApiError],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting) return;

    const nextErrors: RegisterFieldErrors = {
      name: getNameErrorMessage(name, t.auth.validation),
      email: getEmailErrorMessage(email, t.auth.validation),
      password: getPasswordErrorMessage(password, t.auth.validation),
      confirmPassword: getConfirmPasswordErrorMessage(password, confirmPassword, t.auth.validation),
      acceptedTerms: acceptedTerms ? undefined : t.auth.register.termsRequiredError,
    };

    const failed =
      Boolean(nextErrors.name) ||
      Boolean(nextErrors.email) ||
      Boolean(nextErrors.password) ||
      Boolean(nextErrors.confirmPassword) ||
      Boolean(nextErrors.acceptedTerms);

    if (failed) {
      setErrors(nextErrors);

      if (!acceptedTerms)
        notification.warning(t.auth.register.errorTitle, t.auth.register.termsRequiredError);

      return;
    }

    setErrors({});
    setSubmitting(true);
    showLoading(t.auth.register.submittingMessage);

    try {
      await register({
        name: name.trim(),
        email: email.trim(),
        password,
        confirmPassword,
        acceptedTerms,
        locale,
      });
      notification.success(t.auth.register.successMessage);
      navigate('/tracking', { replace: true });
    } catch (error) {
      notification.error(
        t.auth.register.errorTitle,
        translateApiError(error, t.errors.INTERNAL_SERVER_ERROR),
      );
    } finally {
      hideLoading();
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title={t.auth.register.title}
      subtitle={t.auth.register.subtitle}
      footer={
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {t.auth.register.alreadyHaveAccount}{' '}
          <Link
            to="/login"
            className="font-semibold text-sky-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-sky-400"
          >
            {t.auth.register.signInLink}
          </Link>
        </p>
      }
    >
      <GoogleSignInSection
        onCredential={handleGoogleCredential}
        onError={handleGoogleError}
        disabled={submitting}
        showTermsNotice
      />

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          name="name"
          type="text"
          label={t.auth.register.nameLabel}
          placeholder={t.auth.register.namePlaceholder}
          value={name}
          onChange={e => {
            setName(e.target.value);

            if (errors.name) setErrors(prev => ({ ...prev, name: undefined }));
          }}
          error={errors.name}
          autoComplete="name"
          maxLength={NAME_MAX_LENGTH}
          required
          disabled={submitting}
        />

        <EmailInput
          name="email"
          label={t.auth.register.emailLabel}
          placeholder={t.auth.register.emailPlaceholder}
          value={email}
          onChange={e => {
            setEmail(e.target.value);

            if (errors.email) setErrors(prev => ({ ...prev, email: undefined }));
          }}
          error={errors.email}
          required
          disabled={submitting}
        />

        <div className="space-y-2.5">
          <PasswordInput
            name="password"
            label={t.auth.register.passwordLabel}
            placeholder={t.auth.register.passwordPlaceholder}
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
          label={t.auth.register.confirmPasswordLabel}
          placeholder={t.auth.register.confirmPasswordPlaceholder}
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

        <div className="space-y-1.5">
          <div className="flex items-start gap-2.5">
            <input
              id="register-accepted-terms"
              name="acceptedTerms"
              type="checkbox"
              checked={acceptedTerms}
              onChange={e => {
                setAcceptedTerms(e.target.checked);

                if (errors.acceptedTerms)
                  setErrors(prev => ({ ...prev, acceptedTerms: undefined }));
              }}
              required
              aria-required="true"
              aria-invalid={Boolean(errors.acceptedTerms)}
              aria-describedby={errors.acceptedTerms ? 'register-terms-error' : undefined}
              disabled={submitting}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-sky-600 focus:ring-sky-500 dark:border-slate-700 dark:bg-obsidian-800"
            />
            <label
              htmlFor="register-accepted-terms"
              className="text-xs leading-relaxed text-slate-600 dark:text-slate-300"
            >
              {renderTermsAgreementLabel(
                t.auth.register.termsAgreement,
                t.auth.register.termsOfUseLink,
                t.auth.register.privacyPolicyLink,
              )}
              <span className="ml-1 text-rose-600 dark:text-rose-400" aria-hidden="true">
                *
              </span>
            </label>
          </div>

          {errors.acceptedTerms && (
            <p
              id="register-terms-error"
              role="alert"
              className="text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {errors.acceptedTerms}
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={submitting}
          disabled={submitting}
          className="w-full"
        >
          {t.auth.register.submitButton}
        </Button>
      </form>
    </AuthLayout>
  );
}
