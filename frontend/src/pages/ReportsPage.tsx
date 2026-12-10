import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui';
import { useI18n } from '@/hooks/useI18n';

export function ReportsPage() {
  const { t } = useI18n();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {t.reports.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {t.reports.subtitle}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t.reports.summaryTitle}</CardTitle>
          <CardDescription>
            {t.reports.summaryDescription}
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-slate-600 dark:text-slate-400">
          {t.reports.placeholderBody}
        </CardContent>
      </Card>
    </div>
  );
}
