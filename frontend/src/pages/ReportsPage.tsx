import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui';

export function ReportsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Work Reports
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Morning hours, lunch break duration, afternoon hours, total daily hours, and variance against expected schedule.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Daily &amp; Period Summary</CardTitle>
          <CardDescription>
            Accounts for registered lunch breaks and additional time off entries.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-slate-600 dark:text-slate-400">
          Report tables and export actions will connect here once work session tracking endpoints are implemented.
        </CardContent>
      </Card>
    </div>
  );
}
