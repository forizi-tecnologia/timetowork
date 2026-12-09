import { LoadingProvider } from '@/contexts/LoadingContext';
import { NotificationProvider } from '@/contexts/NotificationContext';
import { PreferencesProvider } from '@/contexts/PreferencesContext';
import { AppRouter } from '@/router/AppRouter';

export function App() {
  return (
    <PreferencesProvider>
      <NotificationProvider>
        <LoadingProvider>
          <AppRouter />
        </LoadingProvider>
      </NotificationProvider>
    </PreferencesProvider>
  );
}

export default App;
