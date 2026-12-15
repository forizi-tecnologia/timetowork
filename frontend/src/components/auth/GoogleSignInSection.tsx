import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useGoogleIdentity } from '@/hooks/useGoogleIdentity';
import { useI18n } from '@/hooks/useI18n';

export interface GoogleSignInSectionProps {
  onCredential: (credential: string) => Promise<void> | void;
  onError: (error: unknown) => void;
  disabled?: boolean;
  showTermsNotice?: boolean;
}

const TOKEN_PATTERN = /(\{terms\}|\{privacy\})/;

function renderTermsNotice(
  template: string,
  termsLabel: string,
  privacyLabel: string,
): ReactNode[] {
  const parts = template.split(TOKEN_PATTERN);

  return parts.map((part, index) => {
    if (part === '{terms}')
      return (
        <Link
          key={`google-terms-${index}`}
          to="/terms"
          className="font-semibold text-sky-600 underline hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
        >
          {termsLabel}
        </Link>
      );

    if (part === '{privacy}')
      return (
        <Link
          key={`google-privacy-${index}`}
          to="/privacy"
          className="font-semibold text-sky-600 underline hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
        >
          {privacyLabel}
        </Link>
      );

    return <span key={`google-text-${index}`}>{part}</span>;
  });
}

export function GoogleSignInSection({
  onCredential,
  onError,
  disabled = false,
  showTermsNotice = false,
}: GoogleSignInSectionProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { t } = useI18n();
  const { available, unavailable } = useGoogleIdentity({
    containerRef,
    onCredential,
    onError,
    reportErrorImmediately: true,
  });

  if (!available) return null;

  return (
    <div className="mb-4 space-y-3">
      {unavailable ? (
        <p
          role="status"
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-center text-xs text-slate-600 dark:border-slate-700 dark:bg-obsidian-800/70 dark:text-slate-300"
        >
          {t.auth.google.unavailable}
        </p>
      ) : (
        <div
          aria-busy={disabled}
          className={disabled ? 'pointer-events-none opacity-60' : undefined}
        >
          <div
            ref={containerRef}
            data-testid="google-signin-button"
            className="google-gsi-container flex min-h-[44px] w-full items-center justify-center [color-scheme:light]"
          />
        </div>
      )}

      {showTermsNotice && !unavailable && (
        <p className="text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {renderTermsNotice(
            t.auth.google.registerTermsNotice,
            t.auth.register.termsOfUseLink,
            t.auth.register.privacyPolicyLink,
          )}
        </p>
      )}

      <div className="relative flex items-center py-1">
        <div className="grow border-t border-slate-200 dark:border-slate-700" />
        <span className="mx-3 shrink-0 text-xs font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
          {t.common.or}
        </span>
        <div className="grow border-t border-slate-200 dark:border-slate-700" />
      </div>
    </div>
  );
}
