import { useCallback, useEffect, useState } from 'react';
import { api, csrfHeaders } from '../api/client';
import { useAuth } from '../contexts/auth';
import { useTranslation } from '../i18n';
import { useRefreshListener } from '../hooks/useRefreshListener';
import { serviceLabel, statusColor } from '../services';

type ServiceStatus = Record<
  string,
  { status: string; message: string; container: string; dashboard_url?: string; product?: string }
>;

const serviceIcons: Record<string, string> = {
  rspamd: '🛡️',
  redis: '⚡',
  clamav: '🦠',
};

export function StackServicesPage() {
  const [services, setServices] = useState<ServiceStatus>({});
  const csrf = useAuth((s) => s.csrfToken);
  const { t } = useTranslation();

  const load = useCallback(() => {
    void api.get('/integrations/status').then((r) => setServices(r.data)).catch(() => undefined);
  }, []);

  useEffect(() => { load(); }, [load]);
  useRefreshListener(load);

  const restart = async (name: string) => {
    try {
      await api.post(`/integrations/${name}/restart`, {}, { headers: csrfHeaders(csrf) });
    } catch (e: any) {
      window.alert(`${t.common.restart_failed}: ${e?.response?.data?.detail ?? name}`);
    }
    load();
  };

  return (
    <div className="panel">
      <h1>{t.stack_services.title}</h1>
      <p>{t.stack_services.desc}</p>
      <div className="stats-grid">
        {Object.entries(services).map(([name, value]) => (
          <div key={name} className="stat-card" style={{ textAlign: 'left' }}>
            <div style={{ fontSize: '1.4rem', marginBottom: '.4rem' }}>
              {serviceIcons[name] ?? '🔧'} {serviceLabel(name, value.product)}
            </div>
            <div style={{ marginBottom: '.25rem' }}>
              {t.common.status}:{' '}
              <strong
                style={{
                  color: statusColor(value.status),
                }}
              >
                {value.status === 'disabled' ? t.common.disabled : value.status}
              </strong>
            </div>
            <small style={{ display: 'block', opacity: 0.8, marginBottom: '.5rem' }}>
              {value.message}
            </small>
            <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginTop: '.5rem' }}>
              {value.status !== 'disabled' && (
                <button onClick={() => restart(name)}>{t.stack_services.restart}</button>
              )}
              {value.dashboard_url && (
                <a
                  href={value.dashboard_url}
                  target="_blank"
                  rel="noreferrer"
                  className="button-link"
                >
                  {t.stack_services.open_dashboard}
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
