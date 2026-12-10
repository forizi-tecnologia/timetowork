import { CheckCircle2, Circle } from 'lucide-react';
import { useI18n } from '@/hooks/useI18n';
import { getPasswordRuleStatus } from '@/utils/authValidation';

export interface PasswordRulesChecklistProps {
  password: string;
}

export function PasswordRulesChecklist({ password }: PasswordRulesChecklistProps) {
  const { t } = useI18n();
  const status = getPasswordRuleStatus(password);

  const rules = [
    { key: 'minLength', label: t.auth.passwordRules.minLength, met: status.minLength },
    { key: 'hasLetter', label: t.auth.passwordRules.hasLetter, met: status.hasLetter },
    { key: 'hasNumber', label: t.auth.passwordRules.hasNumber, met: status.hasNumber },
    { key: 'hasSpecialChar', label: t.auth.passwordRules.hasSpecialChar, met: status.hasSpecialChar },
  ];

  return (
    <div
      aria-live="polite"
      className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-obsidian-950/60"
    >
      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
        {t.auth.passwordRules.title}
      </p>
      <ul className="mt-2 space-y-1.5">
        {rules.map(rule => {
          const Icon = rule.met ? CheckCircle2 : Circle;
          const iconClass = rule.met
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-slate-400 dark:text-slate-500';
          const textClass = rule.met
            ? 'text-emerald-700 dark:text-emerald-300'
            : 'text-slate-600 dark:text-slate-400';

          return (
            <li key={rule.key} className="flex items-center gap-2 text-xs">
              <Icon className={`h-3.5 w-3.5 shrink-0 ${iconClass}`} aria-hidden="true" />
              <span className={textClass}>{rule.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
