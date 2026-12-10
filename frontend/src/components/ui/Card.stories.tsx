import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './Button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './Card';

const meta: Meta<typeof Card> = {
  title: 'UI/Card',
  component: Card,
  tags: ['autodocs'],
};

export default meta;

type Story = StoryObj<typeof Card>;

export const StandardCard: Story = {
  render: () => (
    <Card className="max-w-md">
      <CardHeader>
        <CardTitle>Schedule Configuration</CardTitle>
        <CardDescription>
          Default minimum lunch duration is 60 minutes (1 hour) and can be customized here.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Configured surfaces use white cards in light mode and obsidian-900 in dark mode.
        </p>
      </CardContent>
      <CardFooter>
        <Button variant="primary">Save work schedule</Button>
      </CardFooter>
    </Card>
  ),
};

export const DangerZoneCard: Story = {
  render: () => (
    <Card className="max-w-md border-rose-200 dark:border-rose-500/30">
      <CardHeader>
        <CardTitle className="text-rose-700 dark:text-rose-400">Danger Zone</CardTitle>
        <CardDescription>
          Permanently delete your account and all work tracking records.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="danger">Delete account</Button>
      </CardContent>
    </Card>
  ),
};
