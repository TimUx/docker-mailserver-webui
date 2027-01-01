import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { api, csrfHeaders } from '../api/client';
import { useAuth } from '../contexts/auth';
import { useTranslation, type Locale, LANGUAGES } from '../i18n';

type Theme = 'dark' | 'light';

const REFRESH_COOLDOWN_MS = 1500;

function getInitialTheme(): Theme {
  const saved = localStorage.getItem('theme');
  return saved === 'light' ? 'light' : 'dark';
}

function toggleTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark';
}

export function AppLayout() {
  const location = useLocation();
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [refreshing, setRefreshing] = useState(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const csrf = useAuth((s) => s.csrfToken);
  const clear = useAuth((s) => s.clear);
  const { t, locale, setLocale } = useTranslation();

  const links = [
    ['/', '📊', t.nav.dashboard],
    ['/accounts', '👤', t.nav.accounts],
    ['/domains', '🌐', t.nav.domains],
    ['/aliases', '🔀', t.nav.aliases],
    ['/dkim', '🔑', t.nav.dkim],
    ['/dns-wizard', '🧭', t.nav.dns_wizard],
    ['/mail-profile', '📱', t.nav.mail_profiles],
    ['/observability', '📈', t.nav.observability],
    ['/imapsync', '📬', t.nav.imapsync],
    ['/logs', '🧾', t.nav.logs],
    ['/settings', '⚙️', t.nav.settings],
  ];

  useEffect(() => {
    document.body.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => () => { if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current); }, []);

  const handleRefresh = () => {
    if (refreshing) return;
    setRefreshing(true);
    window.dispatchEvent(new CustomEvent('dms-refresh'));
    refreshTimerRef.current = setTimeout(() => setRefreshing(false), REFRESH_COOLDOWN_MS);
  };

  const handleLogout = async () => {
    await api.post('/auth/logout', {}, { headers: csrfHeaders(csrf) }).catch(() => undefined);
    clear();
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <h2>{t.sidebar.title}</h2>
        <button className="theme-toggle" onClick={() => setTheme((previous) => toggleTheme(previous))}>
          {theme === 'dark' ? t.sidebar.dark : t.sidebar.light}
        </button>
        <select
          className="lang-select"
          value={locale}
          onChange={(e) => setLocale(e.target.value as Locale)}
          aria-label={t.sidebar.language}
        >
          {Object.entries(LANGUAGES).map(([code, name]) => (
            <option key={code} value={code}>🌐 {name}</option>
          ))}
        </select>
        {links.map(([to, icon, label]) => (
          <Link key={to} to={to} className={location.pathname === to ? 'active' : ''}>
            <span>{icon}</span> {label}
          </Link>
        ))}
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '.5rem' }}>
          <button onClick={handleRefresh} title={t.sidebar.refresh} disabled={refreshing}>
            <span className={refreshing ? 'spin' : undefined}>🔄</span>
            {' '}{t.sidebar.refresh_label}
          </button>
          <button onClick={handleLogout}>{t.sidebar.logout}</button>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}

