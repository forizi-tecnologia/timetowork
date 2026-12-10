import type { Preview } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router-dom';
import { I18nProvider } from '../src/contexts/I18nContext';
import { LoadingProvider } from '../src/contexts/LoadingContext';
import { NotificationProvider } from '../src/contexts/NotificationContext';
import { PreferencesProvider } from '../src/contexts/PreferencesContext';
import type { ThemeMode } from '../src/hooks/usePreferences';
import { StoryRuntimeSync } from '../src/stories/StoryRuntimeSync';
import type { SupportedLocale } from '../src/types/auth';
import '../src/index.css';

const preview: Preview = {
  globalTypes: {
    theme: {
      name: 'Theme',
      description: 'Global theme for Time to Work components',
      defaultValue: 'dark',
      toolbar: {
        icon: 'circlehollow',
        items: [
          { value: 'dark', title: 'Dark (Obsidian)' },
          { value: 'light', title: 'Light' },
        ],
        dynamicTitle: true,
      },
    },
    locale: {
      name: 'Locale',
      description: 'Active i18n language',
      defaultValue: 'pt-BR',
      toolbar: {
        icon: 'globe',
        items: [
          { value: 'pt-BR', title: 'Português (Brasil)' },
          { value: 'en-US', title: 'English (US)' },
        ],
        dynamicTitle: true,
      },
    },
  },
  parameters: {
    layout: 'padded',
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    options: {
      storySort: {
        order: ['Design System', ['Overview & Standards', 'Tokens & Guidelines'], 'UI', 'Work', '*'],
      },
    },
  },
  decorators: [
    (Story, context) => {
      const theme = (context.globals.theme as ThemeMode | undefined) ?? 'dark';
      const locale = (context.globals.locale as SupportedLocale | undefined) ?? 'pt-BR';

      return (
        <I18nProvider>
          <PreferencesProvider>
            <NotificationProvider>
              <LoadingProvider>
                <MemoryRouter>
                  <StoryRuntimeSync theme={theme} locale={locale}>
                    <Story />
                  </StoryRuntimeSync>
                </MemoryRouter>
              </LoadingProvider>
            </NotificationProvider>
          </PreferencesProvider>
        </I18nProvider>
      );
    },
  ],
};

export default preview;
