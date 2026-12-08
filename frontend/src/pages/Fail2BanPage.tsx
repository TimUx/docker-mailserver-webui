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

export function Fail2BanPage() {
  const [jails, setJails] = useState<JailInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [unbanning, setUnbanning] = useState<string | null>(null);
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

  const totalBanned = jails.reduce((sum, j) => sum + j.currently_banned, 0);

  return (
    <div className="panel">
      <h1>{t.fail2ban.title}</h1>
      <p>{t.fail2ban.desc}</p>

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

            {/* Ignored IPs */}
            {jail.ignoreip && jail.ignoreip.length > 0 && (
              <div style={{ fontSize: '.75rem', opacity: .6, marginBottom: '.5rem' }}>
                {t.fail2ban.ignored_ips}: {jail.ignoreip.join(', ')}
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
    </div>
  );
}
