import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { api, csrfHeaders } from '../api/client';
import { IconGlobe, IconUsers, IconForward, IconSync, IconTag, LogoMailserver, SERVICE_LOGOS } from '../components/Icons';
import { useAuth } from '../contexts/auth';
import { useTranslation } from '../i18n';
import { useRefreshListener } from '../hooks/useRefreshListener';
import { serviceLabel, statusColor } from '../services';

type ServiceInfo = { status: string; message: string; container: string; dashboard_url?: string; version?: string; product?: string };

const KNOWN_SERVICES: { key: string; icon: ReactNode }[] = [
  { key: 'rspamd', icon: <SERVICE_LOGOS.rspamd size={24} /> },
  { key: 'redis',  icon: <SERVICE_LOGOS.redis size={24} /> },
  { key: 'clamav', icon: <SERVICE_LOGOS.clamav size={24} /> },
];

export function DashboardPage() {
  const [stats, setStats] = useState<Record<string, any> | null>(null);
  const csrf = useAuth((s) => s.csrfToken);
  const { t } = useTranslation();

  const FALLBACK_SERVICE: ServiceInfo = { status: t.common.unknown, message: t.common.no_data, container: '' };

  const load = useCallback(() => {
    api.get('/dashboard').then((r) => setStats(r.data)).catch(() => setStats({}));
  }, []);

  useEffect(() => { load(); }, [load]);
  useRefreshListener(load);

  const restart = async (name: string) => {
    try {
      await api.post(`/integrations/${name}/restart`, {}, { headers: csrfHeaders(csrf) });
    } catch (e: any) {
      window.alert(`${t.common.restart_failed}: ${e?.response?.data?.detail ?? name}`);
    }
    void load();
  };

  const services: Record<string, ServiceInfo> = stats?.security_services ?? {};
  const mailserver: ServiceInfo = stats?.mailserver ?? FALLBACK_SERVICE;

  return (
    <div className="panel">
      <h1>{t.dashboard.title}</h1>
      <p>
        {t.dashboard.system_health}:{' '}
        <strong style={{ color: stats?.system_health === 'ok' ? 'var(--color-ok, #22c55e)' : 'var(--color-warn, #f59e0b)' }}>
          {stats ? String(stats.system_health ?? '-') : '…'}
        </strong>
      </p>
      <div className="stats-grid">
        <div className="stat-card"><span className="stat-label"><IconGlobe size={16} /> {t.dashboard.domains}</span><strong>{stats ? (stats.domains ?? 0) : '…'}</strong></div>
        <div className="stat-card"><span className="stat-label"><IconUsers size={16} /> {t.dashboard.accounts}</span><strong>{stats ? (stats.accounts ?? 0) : '…'}</strong></div>
        <div className="stat-card"><span className="stat-label"><IconForward size={16} /> {t.dashboard.aliases}</span><strong>{stats ? (stats.aliases ?? 0) : '…'}</strong></div>
        <div className="stat-card"><span className="stat-label"><IconSync size={16} /> {t.dashboard.sync_jobs}</span><strong>{stats ? (stats.active_sync_jobs ?? 0) : '…'}</strong></div>

        {/* Mail-server card – always visible */}
        <div className="stat-card stat-card-wide" style={{ textAlign: 'left' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', marginBottom: '.4rem' }}><LogoMailserver size={28} /> <span style={{ fontSize: '1.1rem', fontWeight: 600 }}>docker-mailserver</span></div>
          <div style={{ marginBottom: '.25rem' }}>
            {t.common.status}:{' '}
            <strong style={{ color: statusColor(stats === null ? t.common.unknown : mailserver.status) }}>
              {stats === null ? '…' : mailserver.status}
            </strong>
          </div>
          {stats !== null && mailserver.message && (
            <small style={{ display: 'block', opacity: 0.8, marginBottom: '.5rem' }}>{mailserver.message}</small>
          )}
          {stats !== null && mailserver.version && (
            <small style={{ display: 'flex', alignItems: 'center', gap: '.25rem', opacity: 0.75, marginBottom: '.25rem' }}><IconTag size={12} /> {mailserver.version}</small>
          )}
          {stats !== null && (
            <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginTop: '.5rem' }}>
              <button onClick={() => restart('mailserver')}>{t.dashboard.restart}</button>
            </div>
          )}
        </div>

        {/* Security service cards – always visible */}
        {KNOWN_SERVICES.map(({ key, icon }) => {
          const value: ServiceInfo = services[key] ?? FALLBACK_SERVICE;
          return (
            <div key={key} className="stat-card stat-card-wide" style={{ textAlign: 'left' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem', marginBottom: '.4rem' }}>{icon} <span style={{ fontSize: '1.1rem', fontWeight: 600 }}>{serviceLabel(key, value.product)}</span></div>
              <div style={{ marginBottom: '.25rem' }}>
                {t.common.status}:{' '}
                <strong style={{ color: statusColor(stats === null ? t.common.unknown : value.status) }}>
                  {stats === null ? '…' : value.status === 'disabled' ? t.common.disabled : value.status}
                </strong>
              </div>
              {stats !== null && value.message && (
                <small style={{ display: 'block', opacity: 0.8, marginBottom: '.5rem' }}>{value.message}</small>
              )}
              {stats !== null && value.version && (
                <small style={{ display: 'flex', alignItems: 'center', gap: '.25rem', opacity: 0.75, marginBottom: '.25rem' }}><IconTag size={12} /> {value.version}</small>
              )}
              {stats !== null && (
                <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginTop: '.5rem' }}>
                  {value.status !== 'disabled' && (
                    <button onClick={() => restart(key)}>{t.dashboard.restart}</button>
                  )}
                  {value.dashboard_url && (
                    <a href={value.dashboard_url} target="_blank" rel="noreferrer" className="button-link">
                      {t.dashboard.open_dashboard}
                    </a>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p>{t.dashboard.last_sync}: <strong>{stats ? String(stats.last_sync_status ?? '-') : '…'}</strong></p>
    </div>
  );
}
