import { AuthScreen } from './components/AuthScreen';
import { DashboardShell } from './components/DashboardShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ScreenPlayerPage } from './pages/ScreenPlayerPage';

function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
        Loading JCI Cast...
      </div>
    );
  }

  return user ? <DashboardShell /> : <AuthScreen />;
}

export function App() {
  const isScreenRoute = window.location.pathname.startsWith('/screen');

  if (isScreenRoute) {
    return <ScreenPlayerPage />;
  }

  return (
    <ThemeProvider>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </ThemeProvider>
  );
}
