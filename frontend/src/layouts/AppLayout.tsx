import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { api, csrfHeaders } from '../api/client';
import { useAuth } from '../contexts/auth';
import { useTranslation, type Locale } from '../i18n';

type VersionInfo = { current: string; latest: string | null; update_available: boolean; release_url: string | null };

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
  const [versionInfo, setVersionInfo] = useState<VersionInfo | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const csrf = useAuth((s) => s.csrfToken);
  const clear = useAuth((s) => s.clear);
  const { t, locale, setLocale } = useTranslation();

  const checkVersion = useCallback(() => {
    api.get('/version').then((r) => setVersionInfo(r.data)).catch(() => undefined);
  }, []);

  useEffect(() => { checkVersion(); }, [checkVersion]);

  const links = [
    ['/', '📊', t.nav.dashboard],
    ['/accounts', '👤', t.nav.accounts],
    ['/domains', '🌐', t.nav.domains],
    ['/aliases', '🔀', t.nav.aliases],
    ['/dkim', '🔑', t.nav.dkim],
    ['/dns-wizard', '🧭', t.nav.dns_wizard],
    ['/mail-profile', '📱', t.nav.mail_profiles],
    ['/observability', '📈', t.nav.observability],
    ['/fail2ban', '🛡️', t.nav.fail2ban],
    ['/queue', '📬', t.nav.mail_queue],
    ['/imapsync', '🔄', t.nav.imapsync],
    ['/backup', '💾', t.nav.backup],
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
          <option value="en">🌐 EN</option>
          <option value="de">🌐 DE</option>
          <option value="es">🌐 ES</option>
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
          {versionInfo && (
            <div style={{ fontSize: '.75rem', opacity: .7, textAlign: 'center', paddingTop: '.25rem', borderTop: '1px solid var(--border, rgba(255,255,255,.1))' }}>
              <span>v{versionInfo.current}</span>
              {versionInfo.update_available && versionInfo.release_url ? (
                <a
                  href={versionInfo.release_url}
                  target="_blank"
                  rel="noreferrer"
                  style={{ display: 'block', marginTop: '.25rem', color: '#22c55e', fontSize: '.7rem', textDecoration: 'none' }}
                  title={`${t.sidebar.update_available}: v${versionInfo.latest}`}
                >
                  🆕 v{versionInfo.latest} — {t.sidebar.update_available}
                </a>
              ) : versionInfo.latest ? (
                <span style={{ display: 'block', marginTop: '.15rem', fontSize: '.65rem', opacity: .6 }}>
                  ✅ {t.sidebar.up_to_date}
                </span>
              ) : null}
            </div>
          )}
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}

