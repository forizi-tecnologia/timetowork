import { Eye, EyeOff } from 'lucide-react';
import { useContext, useId, useState, type InputHTMLAttributes } from 'react';
import { I18nContext } from '@/hooks/useI18n';

export interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  error?: string;
  helperText?: string;
  showPasswordLabel?: string;
  hidePasswordLabel?: string;
}

const DEFAULT_SHOW_LABEL = 'Show password';
const DEFAULT_HIDE_LABEL = 'Hide password';

export function PasswordInput({
  label,
  required = false,
  autoComplete = 'off',
  error,
  helperText,
  showPasswordLabel,
  hidePasswordLabel,
  id,
  disabled = false,
  className = '',
  ...rest
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const i18n = useContext(I18nContext);
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  const resolvedShowLabel =
    showPasswordLabel ?? i18n?.t.auth.passwordInput.showPassword ?? DEFAULT_SHOW_LABEL;
  const resolvedHideLabel =
    hidePasswordLabel ?? i18n?.t.auth.passwordInput.hidePassword ?? DEFAULT_HIDE_LABEL;
  const toggleLabel = visible ? resolvedHideLabel : resolvedShowLabel;
  const ToggleIcon = visible ? EyeOff : Eye;

  const describedBy = error ? errorId : helperText ? helperId : undefined;
  const borderClass = error
    ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/30'
    : 'border-slate-300 focus:border-sky-500 focus:ring-sky-500/30 dark:border-slate-700 dark:focus:border-sky-400';

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-slate-700 dark:text-slate-300">
        {label}
        {required && (
          <span className="ml-1 text-rose-600 dark:text-rose-400" aria-hidden="true">
            *
          </span>
        )}
      </label>

      <div className="relative">
        <input
          id={inputId}
          type={visible ? 'text' : 'password'}
          required={required}
          disabled={disabled}
          autoComplete={autoComplete}
          aria-required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`w-full rounded-lg border bg-white py-2 pl-3 pr-10 text-sm text-slate-900 shadow-xs transition-colors placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 dark:bg-obsidian-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:bg-obsidian-900 dark:disabled:text-slate-600 ${borderClass} ${className}`}
          {...rest}
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => setVisible(prev => !prev)}
          aria-label={toggleLabel}
          aria-pressed={visible}
          title={toggleLabel}
          className="absolute inset-y-0 right-0 flex items-center rounded-r-lg px-2.5 text-slate-500 transition-colors hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-400 dark:hover:text-slate-200"
        >
          <ToggleIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}

      {!error && helperText && (
        <p id={helperId} className="text-xs text-slate-500 dark:text-slate-400">
          {helperText}
        </p>
      )}
    </div>
  );
}
