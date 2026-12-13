import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { api } from './api/client';
import { useAuth } from './contexts/auth';
import { AppLayout } from './layouts/AppLayout';
import { AccountsPage } from './pages/AccountsPage';
import { AliasesPage } from './pages/AliasesPage';
import { DashboardPage } from './pages/DashboardPage';
import { DkimPage } from './pages/DkimPage';
import { DnsWizardPage } from './pages/DnsWizardPage';
import { MtaStsPage } from './pages/MtaStsPage';
import { AutodiscoverPage } from './pages/AutodiscoverPage';
import { BackupPage } from './pages/BackupPage';
import { Fail2BanPage } from './pages/Fail2BanPage';
import { RelayPage } from './pages/RelayPage';
import { RestrictionsPage } from './pages/RestrictionsPage';
import { MailStatsPage } from './pages/MailStatsPage';

import { MailQueuePage } from './pages/MailQueuePage';
import { DomainsPage } from './pages/DomainsPage';
import { ImapSyncPage } from './pages/ImapSyncPage';
import { LoginPage } from './pages/LoginPage';
import { LogsPage } from './pages/LogsPage';
import { MailProfilePage } from './pages/MailProfilePage';
import { ObservabilityPage } from './pages/ObservabilityPage';
import { RspamdPage } from './pages/RspamdPage';
import { SettingsPage } from './pages/SettingsPage';

function getCsrfCookie(name: string): string | undefined {
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length === 2) return parts.pop()?.split(';').shift();
  return undefined;
}

function Protected({ initializing }: { initializing: boolean }) {
  const user = useAuth((s) => s.user);
  if (initializing) return null;
  return user ? <AppLayout /> : <Navigate to="/login" />;
}

export function App() {
  const setAuth = useAuth((s) => s.setAuth);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    const csrf = getCsrfCookie('dms_csrf');
    if (csrf) {
      api.get('/auth/me')
        .then((r) => setAuth(r.data, csrf))
        .catch(() => undefined)
        .finally(() => setInitializing(false));
    } else {
      setInitializing(false);
    }
  // setAuth is a stable Zustand action — safe to omit from deps.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<Protected initializing={initializing} />}>
        <Route index element={<DashboardPage />} />
        <Route path="accounts" element={<AccountsPage />} />
        <Route path="domains" element={<DomainsPage />} />
        <Route path="aliases" element={<AliasesPage />} />
        <Route path="dkim" element={<DkimPage />} />
        <Route path="imapsync" element={<ImapSyncPage />} />
        <Route path="dns-wizard" element={<DnsWizardPage />} />
        <Route path="mta-sts" element={<MtaStsPage />} />
        <Route path="autodiscover" element={<AutodiscoverPage />} />
        <Route path="mail-profile" element={<MailProfilePage />} />
        <Route path="observability" element={<ObservabilityPage />} />
        <Route path="fail2ban" element={<Fail2BanPage />} />
        <Route path="relay" element={<RelayPage />} />
        <Route path="restrictions" element={<RestrictionsPage />} />
        <Route path="mail-stats" element={<MailStatsPage />} />

        <Route path="rspamd" element={<RspamdPage />} />
        <Route path="queue" element={<MailQueuePage />} />
        <Route path="backup" element={<BackupPage />} />
        <Route path="logs" element={<LogsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  );
}
