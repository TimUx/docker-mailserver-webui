import { useCallback, useEffect, useState } from 'react';
import { api, csrfHeaders, extractDetail } from '../api/client';
import { useToast } from '../components/Toast';
import { useAuth } from '../contexts/auth';
import { useTranslation } from '../i18n';
import { useRefreshListener } from '../hooks/useRefreshListener';

type JailInfo = {
  jail: string;
  currently_banned: number;
  total_banned: number;
  currently_failed: number;
  total_failed: number;
  banned_ips: string[];
  bantime?: number;
  maxretry?: number;
  findtime?: number;
  ignoreip?: string[];
};

function formatDuration(seconds: number): string {
  if (seconds >= 86400) {
    const d = Math.floor(seconds / 86400);
    return `${d}d`;
  }
  if (seconds >= 3600) {
    const h = Math.floor(seconds / 3600);
    return `${h}h`;
  }
  return `${Math.floor(seconds / 60)}m`;
}

type Tab = 'jails' | 'log';

export function Fail2BanPage() {
  const [jails, setJails] = useState<JailInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unbanning, setUnbanning] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('jails');
  const [logText, setLogText] = useState('');
  const [logLoading, setLogLoading] = useState(false);
  const [banIp, setBanIp] = useState<{ jail: string; ip: string } | null>(null);
  const [ignoreIp, setIgnoreIp] = useState<{ jail: string; ip: string } | null>(null);
  const csrf = useAuth((s) => s.csrfToken);
  const toast = useToast((s) => s.add);
  const { t } = useTranslation();

  const load = useCallback(() => {
    setError('');
    api.get('/fail2ban/status')
      .then((r) => setJails(r.data.jails))
      .catch(() => setError(t.fail2ban.failed_load))
      .finally(() => setLoading(false));
  }, [t]);

  useEffect(() => { load(); }, [load]);
  useRefreshListener(load);

  const loadLog = useCallback(() => {
    setLogLoading(true);
    api.get('/fail2ban/log')
      .then((r) => setLogText(r.data.log || ''))
      .catch(() => toast(t.fail2ban.failed_log))
      .finally(() => setLogLoading(false));
  }, [t, toast]);

  useEffect(() => {
    if (tab === 'log') loadLog();
  }, [tab, loadLog]);

  const handleUnban = async (jail: string, ip: string) => {
    if (!confirm(t.fail2ban.unban_confirm(ip, jail))) return;
    setUnbanning(`${jail}:${ip}`);
    try {
      await api.post(`/fail2ban/${jail}/unban/${ip}`, {}, { headers: csrfHeaders(csrf) });
      toast(t.fail2ban.unbanned);
      load();
    } catch (e: any) {
      toast(extractDetail(e, t.fail2ban.failed_unban));
    } finally {
      setUnbanning(null);
    }
  };

  const handleUnbanAll = async () => {
    if (!confirm(t.fail2ban.unban_all_confirm)) return;
    try {
      await api.post('/fail2ban/unban-all', {}, { headers: csrfHeaders(csrf) });
      toast(t.fail2ban.unbanned);
      load();
    } catch (e: any) {
      toast(extractDetail(e, t.fail2ban.failed_unban));
    }
  };

  const handleBan = async (jail: string, ip: string) => {
    if (!ip.trim()) return;
    if (!confirm(t.fail2ban.ban_confirm(ip, jail))) return;
    try {
      await api.post(`/fail2ban/${jail}/ban`, { ip }, { headers: csrfHeaders(csrf) });
      toast(t.fail2ban.banned);
      setBanIp(null);
      load();
    } catch (e: any) {
      toast(extractDetail(e, t.fail2ban.failed_ban));
    }
  };

  const handleIgnore = async (jail: string, ip: string) => {
    if (!ip.trim()) return;
    try {
      await api.post(`/fail2ban/${jail}/ignore`, { ip }, { headers: csrfHeaders(csrf) });
      toast(t.fail2ban.ignored);
      setIgnoreIp(null);
      load();
    } catch (e: any) {
      toast(extractDetail(e, t.fail2ban.failed_ignore));
    }
  };

  const handleConsider = async (jail: string, ip: string) => {
    if (!confirm(t.fail2ban.consider_confirm(ip, jail))) return;
    try {
      await api.post(`/fail2ban/${jail}/consider`, { ip }, { headers: csrfHeaders(csrf) });
      toast(t.fail2ban.considered);
      load();
    } catch (e: any) {
      toast(extractDetail(e, t.fail2ban.failed_consider));
    }
  };

  const totalBanned = jails.reduce((sum, j) => sum + j.currently_banned, 0);

  return (
    <div className="panel">
      <h1>{t.fail2ban.title}</h1>
      <p>{t.fail2ban.desc}</p>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '.5rem', marginBottom: '1rem', borderBottom: '1px solid var(--border)' }}>
        <button
          onClick={() => setTab('jails')}
          style={{
            padding: '.5rem 1rem',
            background: 'none',
            border: 'none',
            borderBottom: tab === 'jails' ? '2px solid var(--accent, #3b82f6)' : '2px solid transparent',
            fontWeight: tab === 'jails' ? 600 : 400,
            cursor: 'pointer',
            color: 'inherit',
          }}
        >
          🔒 Jails
        </button>
        <button
          onClick={() => setTab('log')}
          style={{
            padding: '.5rem 1rem',
            background: 'none',
            border: 'none',
            borderBottom: tab === 'log' ? '2px solid var(--accent, #3b82f6)' : '2px solid transparent',
            fontWeight: tab === 'log' ? 600 : 400,
            cursor: 'pointer',
            color: 'inherit',
          }}
        >
          📋 {t.fail2ban.log}
        </button>
      </div>

      {/* Jails Tab */}
      {tab === 'jails' && (
        <>
          {loading && <p>{t.common.loading}</p>}
          {error && <p style={{ color: 'var(--color-warn, #f59e0b)' }}>{error}</p>}

          {!loading && jails.length === 0 && !error && (
            <p style={{ opacity: .5 }}>{t.fail2ban.no_jails}</p>
          )}

          {totalBanned > 0 && (
            <div style={{ marginBottom: '.75rem' }}>
              <button onClick={handleUnbanAll} style={{ color: '#ef4444' }}>
                🔓 {t.fail2ban.unban_all} ({totalBanned})
              </button>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '.75rem' }}>
            {jails.map((jail) => (
              <div key={jail.jail} className="panel" style={{ padding: '.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '.75rem', flexWrap: 'wrap', marginBottom: '.5rem' }}>
                  <span style={{ fontWeight: 600, fontSize: '1.1rem' }}>🔒 {jail.jail}</span>
                  <span style={{
                    fontSize: '.8rem',
                    padding: '.1rem .5rem',
                    borderRadius: '.3rem',
                    background: jail.currently_banned > 0 ? 'rgba(239,68,68,.15)' : 'rgba(34,197,94,.15)',
                    color: jail.currently_banned > 0 ? '#ef4444' : '#16a34a',
                  }}>
                    {jail.currently_banned} {t.fail2ban.currently_banned}
                  </span>
                </div>

                {/* Stats grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '.5rem', marginBottom: '.5rem' }}>
                  <div style={{ fontSize: '.8rem', opacity: .8 }}>
                    {t.fail2ban.total_banned}: <strong>{jail.total_banned}</strong>
                  </div>
                  <div style={{ fontSize: '.8rem', opacity: .8 }}>
                    {t.fail2ban.currently_failed}: <strong>{jail.currently_failed}</strong>
                  </div>
                  <div style={{ fontSize: '.8rem', opacity: .8 }}>
                    {t.fail2ban.total_failed}: <strong>{jail.total_failed}</strong>
                  </div>
                  {jail.bantime != null && (
                    <div style={{ fontSize: '.8rem', opacity: .8 }}>
                      {t.fail2ban.bantime}: <strong>{formatDuration(jail.bantime)}</strong>
                    </div>
                  )}
                  {jail.maxretry != null && (
                    <div style={{ fontSize: '.8rem', opacity: .8 }}>
                      {t.fail2ban.maxretry}: <strong>{jail.maxretry}</strong>
                    </div>
                  )}
                  {jail.findtime != null && (
                    <div style={{ fontSize: '.8rem', opacity: .8 }}>
                      {t.fail2ban.findtime}: <strong>{formatDuration(jail.findtime)}</strong>
                    </div>
                  )}
                </div>

                {/* Actions row */}
                <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginBottom: '.5rem' }}>
                  <button
                    onClick={() => setBanIp(banIp?.jail === jail.jail ? null : { jail: jail.jail, ip: '' })}
                    style={{ fontSize: '.8rem', padding: '.3rem .6rem' }}
                  >
                    🚫 {t.fail2ban.ban}
                  </button>
                  <button
                    onClick={() => setIgnoreIp(ignoreIp?.jail === jail.jail ? null : { jail: jail.jail, ip: '' })}
                    style={{ fontSize: '.8rem', padding: '.3rem .6rem' }}
                  >
                    ✅ {t.fail2ban.ignore}
                  </button>
                </div>

                {/* Ban IP inline form */}
                {banIp?.jail === jail.jail && (
                  <div style={{ display: 'flex', gap: '.4rem', marginBottom: '.5rem', alignItems: 'center' }}>
                    <input
                      type="text"
                      placeholder={t.fail2ban.ban_ip_ph}
                      value={banIp.ip}
                      onChange={(e) => setBanIp({ ...banIp, ip: e.target.value })}
                      onKeyDown={(e) => e.key === 'Enter' && handleBan(jail.jail, banIp.ip)}
                      style={{ flex: 1, fontSize: '.85rem', padding: '.3rem .5rem' }}
                      autoFocus
                    />
                    <button
                      onClick={() => handleBan(jail.jail, banIp.ip)}
                      style={{ fontSize: '.8rem', padding: '.3rem .6rem', color: '#ef4444' }}
                    >
                      🚫 {t.fail2ban.ban}
                    </button>
                    <button
                      onClick={() => setBanIp(null)}
                      style={{ fontSize: '.8rem', padding: '.3rem .5rem' }}
                    >
                      {t.common.cancel}
                    </button>
                  </div>
                )}

                {/* Ignore IP inline form */}
                {ignoreIp?.jail === jail.jail && (
                  <div style={{ display: 'flex', gap: '.4rem', marginBottom: '.5rem', alignItems: 'center' }}>
                    <input
                      type="text"
                      placeholder={t.fail2ban.ignore_ip_ph}
                      value={ignoreIp.ip}
                      onChange={(e) => setIgnoreIp({ ...ignoreIp, ip: e.target.value })}
                      onKeyDown={(e) => e.key === 'Enter' && handleIgnore(jail.jail, ignoreIp.ip)}
                      style={{ flex: 1, fontSize: '.85rem', padding: '.3rem .5rem' }}
                      autoFocus
                    />
                    <button
                      onClick={() => handleIgnore(jail.jail, ignoreIp.ip)}
                      style={{ fontSize: '.8rem', padding: '.3rem .6rem', color: '#16a34a' }}
                    >
                      ✅ {t.fail2ban.ignore}
                    </button>
                    <button
                      onClick={() => setIgnoreIp(null)}
                      style={{ fontSize: '.8rem', padding: '.3rem .5rem' }}
                    >
                      {t.common.cancel}
                    </button>
                  </div>
                )}

                {/* Ignored IPs with remove button */}
                {jail.ignoreip && jail.ignoreip.length > 0 && (
                  <div style={{ fontSize: '.8rem', marginBottom: '.5rem', padding: '.4rem .6rem', background: 'rgba(34,197,94,.08)', borderRadius: '.3rem' }}>
                    <span style={{ fontWeight: 600 }}>{t.fail2ban.ignored_ips}:</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.3rem', marginTop: '.25rem' }}>
                      {jail.ignoreip.map((ip) => (
                        <span key={ip} style={{ display: 'inline-flex', alignItems: 'center', gap: '.25rem', background: 'rgba(34,197,94,.15)', padding: '.15rem .5rem', borderRadius: '.2rem' }}>
                          <code style={{ fontSize: '.8rem' }}>{ip}</code>
                          <button
                            onClick={() => handleConsider(jail.jail, ip)}
                            style={{ fontSize: '.7rem', padding: '0 .2rem', color: '#ef4444', cursor: 'pointer', background: 'none', border: 'none', lineHeight: 1 }}
                            title={t.fail2ban.consider}
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Banned IPs table */}
                {jail.banned_ips.length > 0 ? (
                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: '.5rem' }}>
                    <div style={{ fontSize: '.85rem', fontWeight: 600, marginBottom: '.25rem' }}>
                      {t.fail2ban.banned_ips}
                    </div>
                    {jail.banned_ips.map((ip) => (
                      <div key={ip} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '.25rem 0', gap: '.5rem' }}>
                        <code style={{ fontSize: '.85rem', wordBreak: 'break-all' }}>{ip}</code>
                        <button
                          onClick={() => handleUnban(jail.jail, ip)}
                          disabled={unbanning === `${jail.jail}:${ip}`}
                          style={{ flexShrink: 0, fontSize: '.8rem', color: '#22c55e' }}
                        >
                          🔓 {t.fail2ban.unban}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: '.8rem', opacity: .5, fontStyle: 'italic' }}>
                    {t.fail2ban.no_bans}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {/* Log Tab */}
      {tab === 'log' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '.5rem' }}>
            <button onClick={loadLog} disabled={logLoading} style={{ fontSize: '.8rem' }}>
              🔄 {t.common.refresh}
            </button>
          </div>
          {logLoading && <p>{t.common.loading}</p>}
          {!logLoading && !logText && <p style={{ opacity: .5 }}>{t.fail2ban.no_log}</p>}
          {logText && (
            <pre style={{
              fontSize: '.75rem',
              lineHeight: 1.5,
              padding: '.75rem',
              background: 'var(--bg-secondary, rgba(0,0,0,.05))',
              borderRadius: '.4rem',
              overflow: 'auto',
              maxHeight: '60vh',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-all',
            }}>
              {logText}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
