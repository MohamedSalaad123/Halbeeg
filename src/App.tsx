/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { OfflineIndicator } from './components/PWAInstallButton';
import { SidebarLayout } from './components/SidebarLayout';
import { LanguageProvider, useLanguage } from './i18n';
import { apiFetch, clearAuthToken, setUnauthorizedListener } from './lib/api';
import { AuthPage } from './pages/AuthPage';
import { DailyWorkPage } from './pages/DailyWorkPage';
import { DashboardPage } from './pages/DashboardPage';
import { DriverUsersPage } from './pages/DriverUsersPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { RentalPaymentsPage } from './pages/RentalPaymentsPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { VehiclesPage } from './pages/VehiclesPage';
import type { AuthStatus, AuthUser, NavSection } from './types';

function AppShell() {
  const { t } = useLanguage();
  const [authLoading, setAuthLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [dbConfigured, setDbConfigured] = useState(true);
  const [dbConnected, setDbConnected] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [vehiclesResetKey, setVehiclesResetKey] = useState(0);

  const handleNavigate = (section: NavSection) => {
    if (section === 'vehicles') {
      setVehiclesResetKey((k) => k + 1);
    }
    setActiveSection(section);
  };

  const checkAuth = useCallback(async () => {
    setAuthLoading(true);
    setNetworkError(null);
    try {
      const status = await apiFetch<AuthStatus>('/api/auth/status');
      setNeedsSetup(status.needsSetup);
      setDbConfigured(status.dbConfigured ?? true);
      setDbConnected(status.dbConnected ?? true);
      setDbError(status.dbError ?? null);
      if (status.authenticated && status.user) {
        setUser(status.user);
        if (status.user.role === 'driver') {
          setActiveSection((prev) =>
            prev === 'daily-work' || prev === 'expenses' || prev === 'reports' || prev === 'settings'
              ? prev
              : 'daily-work'
          );
        }
      } else {
        clearAuthToken();
        setUser(null);
      }
    } catch (err) {
      setUser(null);
      setNetworkError(err instanceof Error ? err.message : 'Network connection failed.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedListener(() => {
      setUser(null);
      setActiveSection('dashboard');
    });
    return () => setUnauthorizedListener(null);
  }, []);

  useEffect(() => {
    void checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (!networkError) return;
    const handleOnline = () => {
      void checkAuth();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [networkError, checkAuth]);

  const handleSetupCompleted = () => {
    setNeedsSetup(false);
    setUser(null);
  };

  const handleAuthenticated = (authedUser: AuthUser) => {
    setNeedsSetup(false);
    setUser(authedUser);
    setActiveSection(authedUser.role === 'driver' ? 'daily-work' : 'dashboard');
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    clearAuthToken();
    setUser(null);
    setActiveSection('dashboard');
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#064E3B] px-4">
        <div className="text-sm font-medium text-emerald-100">{t('loadingApp')}</div>
      </div>
    );
  }

  if (networkError || !dbConnected || needsSetup || !user) {
    return (
      <AuthPage
        needsSetup={needsSetup}
        dbConfigured={dbConfigured}
        dbConnected={dbConnected}
        dbError={dbError}
        networkError={networkError}
        onRetryConnection={() => void checkAuth()}
        onSetupCompleted={handleSetupCompleted}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <SidebarLayout
      activeSection={activeSection}
      onNavigate={handleNavigate}
      onLogout={() => void handleLogout()}
      user={user}
      headerAction={
        activeSection !== 'daily-work' ? (
          <button
            type="button"
            onClick={() => handleNavigate('daily-work')}
            className="min-h-[38px] rounded-lg bg-[#059669] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#047857] whitespace-nowrap shrink-0"
          >
            {t('recordDailyWorkCta')}
          </button>
        ) : null
      }
    >
      {activeSection === 'dashboard' && user.role === 'admin' && (
        <DashboardPage onNavigate={handleNavigate} />
      )}
      {activeSection === 'vehicles' && user.role === 'admin' && (
        <VehiclesPage resetKey={vehiclesResetKey} />
      )}
      {activeSection === 'daily-work' && <DailyWorkPage user={user} />}
      {activeSection === 'expenses' && <ExpensesPage user={user} />}
      {activeSection === 'rental-payments' && user.role === 'admin' && <RentalPaymentsPage />}
      {activeSection === 'reports' && <ReportsPage user={user} />}
      {activeSection === 'users' && user.role === 'admin' && <DriverUsersPage />}
      {activeSection === 'settings' && <SettingsPage user={user} onUserUpdated={setUser} />}
    </SidebarLayout>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppShell />
      <OfflineIndicator />
    </LanguageProvider>
  );
}
