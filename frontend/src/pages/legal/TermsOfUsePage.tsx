import { Link } from 'react-router-dom';
import { useI18n } from '@/hooks/useI18n';
import type { LegalSection } from '@/locales';
import { LegalLayout } from './LegalLayout';

const CONTACT_EMAIL = 'contato@forizi.com.br';

function TermsSection({ section }: { section: LegalSection }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{section.title}</h2>
      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{section.content}</p>
    </section>
  );
}

export function TermsOfUsePage() {
  const { t } = useI18n();

  return (
    <LegalLayout
      title={t.terms.title}
      lastUpdated={t.terms.lastUpdated}
      backLabel={t.terms.backToHome}
    >
      <p className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 text-sm font-medium leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-obsidian-950/60 dark:text-slate-200">
        {t.terms.intro}
      </p>

      <TermsSection section={t.terms.section1} />

      <section className="space-y-2.5">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          {t.terms.section2.title}
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {t.terms.section2.items.map(item => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {t.terms.section2.contactPrompt}{' '}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="font-medium text-sky-600 underline hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
          >
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </section>

      <TermsSection section={t.terms.section3} />

      <section className="space-y-2.5">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          {t.terms.section4.title}
        </h2>
        {t.terms.section4.intro && (
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {t.terms.section4.intro}
          </p>
        )}
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {t.terms.section4.items.map(item => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          {t.terms.section5.title}
        </h2>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {t.terms.section5.content}{' '}
          <Link
            to="/privacy"
            className="font-semibold text-sky-600 underline hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
          >
            {t.terms.section5.privacyLinkLabel}
          </Link>
          .
        </p>
      </section>

      <TermsSection section={t.terms.section6} />
      <TermsSection section={t.terms.section7} />
      <TermsSection section={t.terms.section8} />
      <TermsSection section={t.terms.section9} />

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          {t.terms.section10.title}
        </h2>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {t.terms.section10.content}{' '}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="font-medium text-sky-600 underline hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
          >
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      </section>

      <div className="border-t border-slate-200 pt-6 text-sm dark:border-slate-800">
        <Link
          to="/privacy"
          className="font-semibold text-sky-600 hover:underline dark:text-sky-400"
        >
          {t.privacy.title}
        </Link>
      </div>
    </LegalLayout>
  );
}
