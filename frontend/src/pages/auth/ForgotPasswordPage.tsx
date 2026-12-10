import { MailCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { getEmailErrorMessage } from '@/components/auth/authFormErrors';
import { Button, Input } from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';
import { useLoading } from '@/hooks/useLoading';
import { useNotification } from '@/hooks/useNotification';
import { interpolate } from '@/locales';
import { authService } from '@/services/authService';
import { EMAIL_MAX_LENGTH } from '@/utils/authValidation';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [sentEmail, setSentEmail] = useState<string | null>(null);

  const { locale, t, translateApiError } = useI18n();
  const { showLoading, hideLoading } = useLoading();
  const notification = useNotification();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting) return;

    const validationError = getEmailErrorMessage(email, t.auth.validation);

    if (validationError) {
      setEmailError(validationError);
      return;
    }

    const normalizedEmail = email.trim();
    setEmailError(undefined);
    setSubmitting(true);
    showLoading(t.auth.forgotPassword.submittingMessage);

    try {
      await authService.forgotPassword({ email: normalizedEmail, locale });
      setSentEmail(normalizedEmail);
    } catch (error) {
      notification.error(
        t.auth.forgotPassword.errorTitle,
        translateApiError(error, t.errors.INTERNAL_SERVER_ERROR),
      );
    } finally {
      hideLoading();
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title={t.auth.forgotPassword.title}
      subtitle={t.auth.forgotPassword.subtitle}
      footer={
        <Link
          to="/login"
          className="text-sm font-semibold text-sky-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-sky-400"
        >
          {t.auth.forgotPassword.backToLogin}
        </Link>
      }
    >
      {sentEmail ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
            <MailCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.auth.forgotPassword.sentTitle}
          </h2>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {interpolate(t.auth.forgotPassword.sentDescription, { email: sentEmail })}
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            name="email"
            type="email"
            label={t.auth.forgotPassword.emailLabel}
            placeholder={t.auth.forgotPassword.emailPlaceholder}
            value={email}
            onChange={e => {
              setEmail(e.target.value);

              if (emailError) setEmailError(undefined);
            }}
            error={emailError}
            autoComplete="email"
            maxLength={EMAIL_MAX_LENGTH}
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
            {t.auth.forgotPassword.submitButton}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
