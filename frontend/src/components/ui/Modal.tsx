import { useContext, useEffect, useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { I18nContext } from '@/hooks/useI18n';
import { enUS } from '@/locales/en-US';
import { Button } from './Button';

export interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  closeOnBackdrop?: boolean;
  showCloseButton?: boolean;
  footer?: ReactNode;
  onSave?: () => void;
  formId?: string;
  saveLabel?: string;
  cancelLabel?: string;
  saving?: boolean;
  children: ReactNode;
  maxWidthClass?: string;
}

export function Modal({
  open,
  title,
  description,
  onClose,
  closeOnBackdrop = true,
  showCloseButton = false,
  footer,
  onSave,
  formId,
  saveLabel,
  cancelLabel,
  saving = false,
  children,
  maxWidthClass = 'max-w-lg',
}: ModalProps) {
  const t = useContext(I18nContext)?.t ?? enUS;
  const resolvedSaveLabel = saveLabel ?? t.common.save;
  const resolvedCancelLabel = cancelLabel ?? t.common.cancel;
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, saving]);

  if (!open) return null;

  const canCloseOnBackdrop = closeOnBackdrop && !saving;
  const submitButtonType = formId ? 'submit' : 'button';

  const resolvedFooter = footer ?? (
    <>
      <Button variant="secondary" onClick={onClose} disabled={saving}>
        {resolvedCancelLabel}
      </Button>
      <Button
        type={submitButtonType}
        form={formId}
        variant="primary"
        loading={saving}
        onClick={formId ? undefined : onSave}
      >
        {resolvedSaveLabel}
      </Button>
    </>
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs dark:bg-black/70"
        aria-hidden="true"
        onClick={canCloseOnBackdrop ? onClose : undefined}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className={`relative z-10 w-full ${maxWidthClass} rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 dark:bg-obsidian-900 dark:ring-slate-700/80`}
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 id={titleId} className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {description}
              </p>
            )}
          </div>
          {showCloseButton && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t.common.closeModal}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 dark:text-slate-400 dark:hover:bg-obsidian-800 dark:hover:text-slate-200"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="px-6 py-5">{children}</div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
          {resolvedFooter}
        </div>
      </div>
    </div>
  );
}
