import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PreferencesProvider } from '@/contexts/PreferencesContext';
import { AppShell } from '../AppShell';

describe('AppShell', () => {
  it('should render primary navigation links, preference toggles, and content', () => {
    render(
      <PreferencesProvider>
        <MemoryRouter initialEntries={['/']}>
          <AppShell>
            <div>Dashboard Content</div>
          </AppShell>
        </MemoryRouter>
      </PreferencesProvider>,
    );

    expect(screen.getByText('Time to Work')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Time Tracking' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Work Schedule' })).toHaveAttribute('href', '/schedule');
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('href', '/reports');
    expect(screen.getByRole('button', { name: /Time format/i })).toBeInTheDocument();
    expect(screen.getByText('Dashboard Content')).toBeInTheDocument();
  });
});
