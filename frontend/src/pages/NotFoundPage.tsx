import { Link } from 'react-router-dom';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui';

export function NotFoundPage() {
  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <CardTitle>Page not found</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          The requested page does not exist in TimeToWork.
        </p>
        <Link to="/">
          <Button variant="primary">Return to Time Tracking</Button>
        </Link>
      </CardContent>
    </Card>
  );
}
