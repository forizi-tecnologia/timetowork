import { ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '@/hooks/useI18n';
import type { LegalListSection, LegalSection } from '@/locales';
import { LegalLayout } from './LegalLayout';

const CONTACT_EMAIL = 'contato@forizi.com.br';

function renderTextWithContactEmail(text: string): ReactNode {
  if (!text.includes(CONTACT_EMAIL)) return text;

  const parts = text.split(CONTACT_EMAIL);

  return parts.map((part, index) => (
    <span key={`${index}-${part.slice(0, 8)}`}>
      {part}
      {index < parts.length - 1 && (
        <a
          href={`mailto:${CONTACT_EMAIL}`}
          className="font-medium text-sky-600 underline hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
        >
          {CONTACT_EMAIL}
        </a>
      )}
    </span>
  ));
}

function TextSection({ section }: { section: LegalSection }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{section.title}</h2>
      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        {renderTextWithContactEmail(section.content)}
      </p>
    </section>
  );
}

function ListSection({ section, highlighted = false }: { section: LegalListSection; highlighted?: boolean }) {
  const containerClass = highlighted
    ? 'rounded-xl border border-sky-200/80 bg-sky-50/70 p-5 dark:border-sky-500/25 dark:bg-sky-500/10'
    : '';

  return (
    <section className={`space-y-2.5 ${containerClass}`}>
      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{section.title}</h2>
      {section.intro && (
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {section.intro}
        </p>
      )}
      <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        {section.items.map(item => (
          <li key={item}>{renderTextWithContactEmail(item)}</li>
        ))}
      </ul>
    </section>
  );
}

export function PrivacyPolicyPage() {
  const { t } = useI18n();

  return (
    <LegalLayout
      title={t.privacy.title}
      lastUpdated={t.privacy.lastUpdated}
      backLabel={t.privacy.backToHome}
    >
      <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-5 dark:border-emerald-500/25 dark:bg-emerald-500/10">
        <div className="flex items-start gap-3">
          <ShieldCheck
            className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.privacy.commitment.title}
            </h2>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              {t.privacy.commitment.content}
            </p>
          </div>
        </div>
      </div>

      <TextSection section={t.privacy.section1} />
      <ListSection section={t.privacy.section2} />
      <ListSection section={t.privacy.section3} />
      <ListSection section={t.privacy.section4} />
      <TextSection section={t.privacy.section5} />
      <TextSection section={t.privacy.section6} />
      <ListSection section={t.privacy.section7} highlighted />
      <TextSection section={t.privacy.section8} />
      <TextSection section={t.privacy.section9} />
      <TextSection section={t.privacy.section10} />

      <div className="border-t border-slate-200 pt-6 text-sm dark:border-slate-800">
        <Link
          to="/terms"
          className="font-semibold text-sky-600 hover:underline dark:text-sky-400"
        >
          {t.terms.title}
        </Link>
      </div>
    </LegalLayout>
  );
}
