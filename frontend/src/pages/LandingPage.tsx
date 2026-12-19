import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Lock,
  Mail,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { LandingMockups } from '@/components/landing/LandingMockups';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { Button, Card, CardContent, LanguageToggle } from '@/components/ui';
import { APP_VERSION } from '@/config/appInfo';
import { useAuth } from '@/hooks/useAuth';
import { useI18n } from '@/hooks/useI18n';
import { useReveal } from '@/hooks/useReveal';

const BENEFIT_ICONS = [ShieldCheck, SlidersHorizontal, Lock];

function revealClass(visible: boolean): string {
  return visible
    ? 'opacity-100 translate-y-0 transition-all duration-700 ease-out'
    : 'opacity-0 translate-y-4 transition-all duration-700 ease-out';
}

export function LandingPage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const howItWorksReveal = useReveal<HTMLElement>();
  const benefitsReveal = useReveal<HTMLElement>();
  const ctaReveal = useReveal<HTMLElement>();

  const primaryCtaTarget = user ? '/tracking' : '/register';
  const primaryHeroLabel = user
    ? t.landing.hero.authenticatedCta
    : t.landing.hero.primaryCta;
  const primaryBannerLabel = user
    ? t.landing.cta.authenticatedCta
    : t.landing.cta.primaryCta;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-obsidian-950 dark:text-slate-100">
      <PublicHeader showAnchors />

      <main className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] bg-[radial-gradient(ellipse_at_top,_rgba(14,165,233,0.16),_transparent_65%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(56,189,248,0.18),_transparent_65%)]"
        />

        <section className="mx-auto max-w-6xl px-4 pb-12 pt-14 sm:px-6 sm:pb-16 sm:pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50/90 px-3.5 py-1 text-xs font-semibold text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.landing.hero.badge}</span>
            </span>

            <h1 className="mt-6 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-slate-50">
              {t.landing.hero.title}
            </h1>

            <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
              {t.landing.hero.subtitle}
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link to={primaryCtaTarget} className="w-full sm:w-auto">
                <Button variant="primary" size="lg" className="w-full sm:w-auto">
                  <span>{primaryHeroLabel}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>

              <a href="#how-it-works" className="w-full sm:w-auto">
                <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                  {t.landing.hero.secondaryCta}
                </Button>
              </a>
            </div>

            <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              {t.landing.hero.highlights.map(highlight => (
                <li key={highlight} className="inline-flex items-center gap-2">
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>{highlight}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <LandingMockups />

        <section
          id="how-it-works"
          ref={howItWorksReveal.ref}
          aria-labelledby="how-it-works-title"
          className={`mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 ${revealClass(howItWorksReveal.visible)}`}
        >
          <div className="mx-auto max-w-2xl text-center">
            <h2
              id="how-it-works-title"
              className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-100"
            >
              {t.landing.howItWorks.sectionTitle}
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
              {t.landing.howItWorks.sectionSubtitle}
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {t.landing.howItWorks.steps.map(step => (
              <Card key={step.title} className="h-full">
                <CardContent className="p-6">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {step.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {step.description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="mt-8 rounded-2xl border border-sky-200/80 bg-sky-50/70 p-6 dark:border-sky-500/25 dark:bg-sky-500/10">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950">
                <Clock className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {t.landing.howItWorks.scenarioTitle}
                </h3>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                  {t.landing.howItWorks.scenarioDescription}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section
          id="features"
          ref={benefitsReveal.ref}
          aria-labelledby="features-title"
          className={`mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 ${revealClass(benefitsReveal.visible)}`}
        >
          <div className="mx-auto max-w-2xl text-center">
            <h2
              id="features-title"
              className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-100"
            >
              {t.landing.benefits.sectionTitle}
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
              {t.landing.benefits.sectionSubtitle}
            </p>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {t.landing.benefits.items.map((item, index) => {
              const Icon = BENEFIT_ICONS[index] ?? ShieldCheck;
              return (
                <Card key={item.title} className="h-full">
                  <CardContent className="p-6">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-sky-600 dark:bg-obsidian-800 dark:text-sky-400">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {item.description}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        <section
          ref={ctaReveal.ref}
          className={`mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6 ${revealClass(ctaReveal.visible)}`}
        >
          <Card className="border-sky-200/80 bg-gradient-to-br from-white via-sky-50/60 to-white dark:border-sky-500/20 dark:from-obsidian-900 dark:via-obsidian-900 dark:to-sky-950/30">
            <CardContent className="flex flex-col items-center justify-between gap-6 p-8 text-center md:flex-row md:text-left">
              <div className="max-w-xl">
                <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {t.landing.cta.title}
                </h2>
                <p className="mt-2 text-sm text-slate-600 sm:text-base dark:text-slate-300">
                  {t.landing.cta.subtitle}
                </p>
              </div>

              <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                <Link to={primaryCtaTarget} className="w-full sm:w-auto">
                  <Button variant="primary" size="lg" className="w-full sm:w-auto">
                    {primaryBannerLabel}
                  </Button>
                </Link>
                {!user && (
                  <Link to="/login" className="w-full sm:w-auto">
                    <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                      {t.landing.cta.secondaryCta}
                    </Button>
                  </Link>
                )}
              </div>
            </CardContent>
          </Card>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white dark:border-slate-800/80 dark:bg-obsidian-950">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-3 px-4 py-8 text-center md:hidden">
          <div className="flex flex-wrap items-center justify-center gap-5 text-sm">
            <Link
              to="/privacy"
              className="text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              {t.landing.footer.privacyPolicy}
            </Link>
            <Link
              to="/terms"
              className="text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              {t.landing.footer.termsOfUse}
            </Link>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.common.byPrefix}{' '}
            <a
              href={t.landing.footer.companyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-slate-700 hover:text-sky-600 hover:underline dark:text-slate-200 dark:hover:text-sky-400"
            >
              {t.landing.footer.companyName}
            </a>
          </p>
        </div>

        <div className="mx-auto hidden max-w-6xl items-center justify-between gap-6 px-6 py-10 md:flex">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.landing.footer.rights}
              </p>
              <span className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-slate-600 dark:border-slate-700 dark:bg-obsidian-800 dark:text-slate-400">
                v{APP_VERSION}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.landing.footer.madeBy}{' '}
              <a
                href={t.landing.footer.companyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-slate-700 hover:text-sky-600 hover:underline dark:text-slate-200 dark:hover:text-sky-400"
              >
                {t.landing.footer.companyName}
              </a>
              {' · '}
              <a
                href={`mailto:${t.landing.footer.contactEmail}`}
                className="inline-flex items-center gap-1 text-sky-600 hover:underline dark:text-sky-400"
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.landing.footer.contactEmail}</span>
              </a>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm">
            <Link
              to="/privacy"
              className="text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              {t.landing.footer.privacyPolicy}
            </Link>
            <Link
              to="/terms"
              className="text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              {t.landing.footer.termsOfUse}
            </Link>
            <LanguageToggle />
          </div>
        </div>
      </footer>
    </div>
  );
}
