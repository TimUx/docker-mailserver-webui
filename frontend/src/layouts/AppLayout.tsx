import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { api, csrfHeaders } from '../api/client';
import {
  IconDashboard, IconUsers, IconGlobe, IconForward, IconKey, IconCompass, IconLock, IconZap,
  IconSmartphone, IconActivity, IconShield, IconBarChart, IconRelay, IconSlash, IconInbox, IconSync, IconArchive,
  IconFile, IconSettings, IconMail, IconRefresh, IconLogout, IconMoon, IconSun, IconFilter,
  FlagEN, FlagDE, FlagES, FlagFR, FlagIT, FlagPT, FlagNL, FlagPL, FlagRU, FlagZH, FlagJA, FlagKO, FlagAR, FlagTR,
} from '../components/Icons';
import { Logo } from '../components/Logo';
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

const LANG_LIST: [Locale, React.FC<{ size?: number }>, string][] = [
  ['en', FlagEN, 'English'], ['de', FlagDE, 'Deutsch'], ['es', FlagES, 'Español'],
  ['fr', FlagFR, 'Français'], ['it', FlagIT, 'Italiano'], ['pt', FlagPT, 'Português'],
  ['nl', FlagNL, 'Nederlands'], ['pl', FlagPL, 'Polski'], ['ru', FlagRU, 'Русский'],
  ['zh', FlagZH, '中文'], ['ja', FlagJA, '日本語'], ['ko', FlagKO, '한국어'],
  ['ar', FlagAR, 'العربية'], ['tr', FlagTR, 'Türkçe'],
];

function LangDropdown({ locale, setLocale }: { locale: Locale; setLocale: (l: Locale) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = LANG_LIST.find(([c]) => c === locale)!;
  const CurrentFlag = current[1];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className="lang-dropdown" ref={ref}>
      <button className="lang-dropdown-toggle" onClick={() => setOpen(!open)} title={current[2]}>
        <CurrentFlag size={22} />
        <span className="lang-dropdown-code">{locale.toUpperCase()}</span>
        <span className="lang-dropdown-arrow">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="lang-dropdown-menu">
          {LANG_LIST.map(([code, Flag, label]) => (
            <button
              key={code}
              className={`lang-dropdown-item${locale === code ? ' active' : ''}`}
              onClick={() => { setLocale(code); setOpen(false); }}
            >
              <Flag size={20} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function AppLayout() {
  const location = useLocation();
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [refreshing, setRefreshing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [versionInfo, setVersionInfo] = useState<VersionInfo | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const csrf = useAuth((s) => s.csrfToken);
  const clear = useAuth((s) => s.clear);
  const { t, locale, setLocale } = useTranslation();

  const checkVersion = useCallback(() => {
    api.get('/version').then((r) => setVersionInfo(r.data)).catch(() => undefined);
  }, []);

  useEffect(() => { checkVersion(); }, [checkVersion]);

  const links: [string, ReactNode, string][] = [
    ['/', <IconDashboard size={16} />, t.nav.dashboard],
    ['/accounts', <IconUsers size={16} />, t.nav.accounts],
    ['/domains', <IconGlobe size={16} />, t.nav.domains],
    ['/aliases', <IconForward size={16} />, t.nav.aliases],
    ['/dkim', <IconKey size={16} />, t.nav.dkim],
    ['/dns-wizard', <IconCompass size={16} />, t.nav.dns_wizard],
    ['/mta-sts', <IconLock size={16} />, t.nav.mta_sts],
    ['/autodiscover', <IconZap size={16} />, t.nav.autodiscover],
    ['/mail-profile', <IconSmartphone size={16} />, t.nav.mail_profiles],
    ['/observability', <IconActivity size={16} />, t.nav.observability],
    ['/fail2ban', <IconShield size={16} />, t.nav.fail2ban],
    ['/relay', <IconRelay size={16} />, t.nav.relay],
    ['/restrictions', <IconSlash size={16} />, t.nav.restrictions],
    ['/mail-stats', <IconBarChart size={16} />, t.nav.mail_stats],
    ['/rspamd', <IconFilter size={16} />, t.nav.rspamd],
    ['/queue', <IconInbox size={16} />, t.nav.mail_queue],
    ['/imapsync', <IconSync size={16} />, t.nav.imapsync],
    ['/backup', <IconArchive size={16} />, t.nav.backup],
    ['/logs', <IconFile size={16} />, t.nav.logs],
    ['/settings', <IconSettings size={16} />, t.nav.settings],
  ];

  useEffect(() => {
    document.body.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => { setMenuOpen(false); }, [location.pathname]);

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
      <header className="mobile-header">
        <button className="hamburger" onClick={() => setMenuOpen((o) => !o)} aria-label="Menu">
          <span className={`hamburger-icon${menuOpen ? ' hamburger-x' : ''}`} />
        </button>
        <Logo size={28} theme={theme} />
        <span className="mobile-title">{t.sidebar.title}</span>
        <div className="mobile-header-actions">
          <button className="icon-btn" onClick={handleRefresh} disabled={refreshing} title={t.sidebar.refresh}>
            <IconRefresh size={16} className={refreshing ? 'spin' : undefined} />
          </button>
          <button className="icon-btn" onClick={() => setTheme((p) => toggleTheme(p))}>
            {theme === 'dark' ? <IconMoon size={16} /> : <IconSun size={16} />}
          </button>
        </div>
      </header>

      {menuOpen && <div className="sidebar-overlay" onClick={() => setMenuOpen(false)} />}

      <aside className={`sidebar${menuOpen ? ' open' : ''}`}>
        <div className="sidebar-top">
          <div className="sidebar-brand">
            <Logo size={48} theme={theme} />
            <h2>{t.sidebar.title}</h2>
          </div>
          <button className="close-menu" onClick={() => setMenuOpen(false)} aria-label="Close">&times;</button>
        </div>
        <div className="sidebar-controls">
          <LangDropdown locale={locale} setLocale={setLocale} />
          <button className="sidebar-ctrl-btn" onClick={() => setTheme((previous) => toggleTheme(previous))} title={theme === 'dark' ? t.sidebar.dark : t.sidebar.light}>
            {theme === 'dark' ? <IconMoon size={16} /> : <IconSun size={16} />}
          </button>
        </div>
        <nav className="sidebar-nav">
          {links.map(([to, icon, label]) => (
            <Link key={to as string} to={to as string} className={location.pathname === to ? 'active' : ''}>
              {icon} {label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button onClick={handleRefresh} title={t.sidebar.refresh} disabled={refreshing}>
            <IconRefresh size={14} className={refreshing ? 'spin' : undefined} />
            {' '}{t.sidebar.refresh_label}
          </button>
          <button onClick={handleLogout}>
            <IconLogout size={14} />
            {' '}{t.sidebar.logout}
          </button>
          {versionInfo && (
            <div className="version-info">
              <span>v{versionInfo.current}</span>
              {versionInfo.update_available && versionInfo.release_url ? (
                <a href={versionInfo.release_url} target="_blank" rel="noreferrer" className="version-update">
                  v{versionInfo.latest} — {t.sidebar.update_available}
                </a>
              ) : versionInfo.latest ? (
                <span className="version-ok">{t.sidebar.up_to_date}</span>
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

