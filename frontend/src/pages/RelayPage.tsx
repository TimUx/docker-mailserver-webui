import { useCallback, useEffect, useState } from 'react';
import { api, csrfHeaders, extractDetail } from '../api/client';
import { useToast } from '../components/Toast';
import { useAuth } from '../contexts/auth';
import { useTranslation } from '../i18n';
import { useRefreshListener } from '../hooks/useRefreshListener';

type Relay = {
  domain: string;
  host: string;
  port: number;
  username: string;
  has_password: boolean;
};

export function RelayPage() {
  const [relays, setRelays] = useState<Relay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [authDomain, setAuthDomain] = useState<string | null>(null);
  const [form, setForm] = useState({ domain: '', host: '', port: '587' });
  const [authForm, setAuthForm] = useState({ username: '', password: '' });
  const csrf = useAuth((s) => s.csrfToken);
  const toast = useToast((s) => s.add);
  const { t } = useTranslation();

  const load = useCallback(() => {
    setError('');
    api.get('/relay')
      .then((r) => setRelays(r.data.relays))
      .catch(() => setError(t.relay.failed_load))
      .finally(() => setLoading(false));
  }, [t]);

  useEffect(() => { load(); }, [load]);
  useRefreshListener(load);

  const handleAdd = async () => {
    if (!form.domain.trim() || !form.host.trim()) return;
    try {
      await api.post('/relay', {
        domain: form.domain,
        host: form.host,
        port: parseInt(form.port) || 25,
      }, { headers: csrfHeaders(csrf) });
      toast(t.relay.added);
      setForm({ domain: '', host: '', port: '587' });
      setShowAddForm(false);
      load();
    } catch (e: any) {
      toast(extractDetail(e, t.relay.failed_add));
    }
  };

  const handleAuth = async (domain: string) => {
    if (!authForm.username.trim() || !authForm.password.trim()) return;
    try {
      await api.post('/relay/auth', {
        domain,
        username: authForm.username,
        password: authForm.password,
      }, { headers: csrfHeaders(csrf) });
      toast(t.relay.auth_added);
      setAuthDomain(null);
      setAuthForm({ username: '', password: '' });
      load();
    } catch (e: any) {
      toast(extractDetail(e, t.relay.failed_auth));
    }
  };

  const handleDelete = async (domain: string) => {
    if (!confirm(t.relay.delete_confirm(domain))) return;
    try {
      await api.delete('/relay', { data: { domain }, headers: csrfHeaders(csrf) });
      toast(t.relay.deleted);
      load();
    } catch (e: any) {
      toast(extractDetail(e, t.relay.failed_delete));
    }
  };

  const handleExclude = async (domain: string) => {
    if (!confirm(t.relay.exclude_confirm(domain))) return;
    try {
      await api.post('/relay/exclude', { domain }, { headers: csrfHeaders(csrf) });
      toast(t.relay.excluded);
      load();
    } catch (e: any) {
      toast(extractDetail(e, t.relay.failed_exclude));
    }
  };

  return (
    <div className="panel">
      <h1>{t.relay.title}</h1>
      <p>{t.relay.desc}</p>

      <div style={{ marginBottom: '1rem' }}>
        <button onClick={() => setShowAddForm(!showAddForm)}>
          {t.relay.add_relay}
        </button>
      </div>

      {/* Add relay form */}
      {showAddForm && (
        <div className="panel" style={{ padding: '.75rem', marginBottom: '1rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '.5rem', marginBottom: '.5rem' }}>
            <input
              type="text"
              placeholder={t.relay.domain_ph}
              value={form.domain}
              onChange={(e) => setForm({ ...form, domain: e.target.value })}
              style={{ fontSize: '.85rem', padding: '.4rem .5rem' }}
            />
            <input
              type="text"
              placeholder={t.relay.host_ph}
              value={form.host}
              onChange={(e) => setForm({ ...form, host: e.target.value })}
              style={{ fontSize: '.85rem', padding: '.4rem .5rem' }}
            />
            <input
              type="text"
              placeholder={t.relay.port_ph}
              value={form.port}
              onChange={(e) => setForm({ ...form, port: e.target.value })}
              style={{ fontSize: '.85rem', padding: '.4rem .5rem', maxWidth: '120px' }}
            />
          </div>
          <div style={{ display: 'flex', gap: '.5rem' }}>
            <button onClick={handleAdd} style={{ fontSize: '.85rem' }}>
              {t.common.save}
            </button>
            <button onClick={() => setShowAddForm(false)} style={{ fontSize: '.85rem' }}>
              {t.common.cancel}
            </button>
          </div>
        </div>
      )}

      {loading && <p>{t.common.loading}</p>}
      {error && <p style={{ color: 'var(--color-warn, #f59e0b)' }}>{error}</p>}

      {!loading && relays.length === 0 && !error && (
        <p style={{ opacity: .5 }}>{t.relay.no_relays}</p>
      )}

      {relays.length > 0 && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{t.relay.domain}</th>
                <th>{t.relay.host}</th>
                <th>{t.relay.port}</th>
                <th>{t.relay.username}</th>
                <th>{t.common.status}</th>
                <th>{t.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {relays.map((r) => (
                <tr key={r.domain}>
                  <td><strong>{r.domain}</strong></td>
                  <td><code style={{ fontSize: '.85rem' }}>{r.host}</code></td>
                  <td>{r.port}</td>
                  <td>{r.username || '—'}</td>
                  <td>
                    <span style={{
                      fontSize: '.75rem',
                      padding: '.1rem .4rem',
                      borderRadius: '.2rem',
                      background: r.has_password ? 'rgba(34,197,94,.15)' : 'rgba(239,68,68,.15)',
                      color: r.has_password ? '#16a34a' : '#ef4444',
                    }}>
                      {r.has_password ? t.relay.has_auth : t.relay.no_auth}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '.3rem', flexWrap: 'wrap' }}>
                      <button
                        onClick={() => {
                          setAuthDomain(authDomain === r.domain ? null : r.domain);
                          setAuthForm({ username: r.username || '', password: '' });
                        }}
                        style={{ fontSize: '.75rem', padding: '.2rem .4rem' }}
                      >
                        {t.relay.add_auth}
                      </button>
                      <button
                        onClick={() => handleExclude(r.domain)}
                        style={{ fontSize: '.75rem', padding: '.2rem .4rem' }}
                      >
                        {t.relay.exclude}
                      </button>
                      <button
                        onClick={() => handleDelete(r.domain)}
                        style={{ fontSize: '.75rem', padding: '.2rem .4rem', color: '#ef4444' }}
                      >
                        {t.common.delete}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Auth inline form */}
      {authDomain && (
        <div className="panel" style={{ padding: '.75rem', marginTop: '.75rem' }}>
          <div style={{ fontWeight: 600, marginBottom: '.5rem' }}>
            {t.relay.add_auth} — {authDomain}
          </div>
          <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginBottom: '.5rem' }}>
            <input
              type="text"
              placeholder={t.relay.username_ph}
              value={authForm.username}
              onChange={(e) => setAuthForm({ ...authForm, username: e.target.value })}
              style={{ flex: 1, minWidth: '150px', fontSize: '.85rem', padding: '.4rem .5rem' }}
              autoFocus
            />
            <input
              type="password"
              placeholder={t.relay.password_ph}
              value={authForm.password}
              onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && handleAuth(authDomain)}
              style={{ flex: 1, minWidth: '150px', fontSize: '.85rem', padding: '.4rem .5rem' }}
            />
          </div>
          <div style={{ display: 'flex', gap: '.5rem' }}>
            <button onClick={() => handleAuth(authDomain)} style={{ fontSize: '.85rem' }}>
              {t.common.save}
            </button>
            <button onClick={() => setAuthDomain(null)} style={{ fontSize: '.85rem' }}>
              {t.common.cancel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
