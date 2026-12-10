import { Link } from 'react-router-dom';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useI18n } from '@/hooks/useI18n';

export function NotFoundPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const backDestination = user ? '/tracking' : '/';
  const backLabel = user ? t.notFound.backToTracking : t.notFound.backToHome;

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <Card className="mx-auto w-full max-w-md">
        <CardHeader>
          <CardTitle>{t.notFound.title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {t.notFound.description}
          </p>
          <Link to={backDestination}>
            <Button variant="primary">{backLabel}</Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
