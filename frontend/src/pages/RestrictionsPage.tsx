import { useCallback, useEffect, useState } from 'react';
import { api, csrfHeaders, extractDetail } from '../api/client';
import { useToast } from '../components/Toast';
import { useAuth } from '../contexts/auth';
import { useTranslation } from '../i18n';
import { useRefreshListener } from '../hooks/useRefreshListener';

export function RestrictionsPage() {
  const [sendRestricted, setSendRestricted] = useState<string[]>([]);
  const [receiveRestricted, setReceiveRestricted] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ email: '', direction: 'send' });
  const csrf = useAuth((s) => s.csrfToken);
  const toast = useToast((s) => s.add);
  const { t } = useTranslation();

  const load = useCallback(() => {
    setError('');
    api.get('/email-restrict')
      .then((r) => {
        setSendRestricted(r.data.send_restricted);
        setReceiveRestricted(r.data.receive_restricted);
      })
      .catch(() => setError(t.restrictions.failed_load))
      .finally(() => setLoading(false));
  }, [t]);

  useEffect(() => { load(); }, [load]);
  useRefreshListener(load);

  const handleAdd = async () => {
    if (!form.email.trim()) return;
    try {
      await api.post('/email-restrict', {
        email: form.email,
        direction: form.direction,
      }, { headers: csrfHeaders(csrf) });
      toast(t.restrictions.added);
      setForm({ email: '', direction: 'send' });
      setShowForm(false);
      load();
    } catch (e: any) {
      toast(extractDetail(e, t.restrictions.failed_add));
    }
  };

  const handleRemove = async (email: string, direction: string) => {
    const dirLabel = direction === 'send' ? t.restrictions.send.toLowerCase() : t.restrictions.receive.toLowerCase();
    if (!confirm(t.restrictions.remove_confirm(email, dirLabel))) return;
    try {
      await api.delete('/email-restrict', {
        data: { email, direction },
        headers: csrfHeaders(csrf),
      });
      toast(t.restrictions.removed);
      load();
    } catch (e: any) {
      toast(extractDetail(e, t.restrictions.failed_remove));
    }
  };

  const hasRestrictions = sendRestricted.length > 0 || receiveRestricted.length > 0;

  return (
    <div className="panel">
      <h1>{t.restrictions.title}</h1>
      <p>{t.restrictions.desc}</p>

      <div style={{ marginBottom: '1rem' }}>
        <button onClick={() => setShowForm(!showForm)}>
          {t.restrictions.add_restriction}
        </button>
      </div>

      {showForm && (
        <div className="panel" style={{ padding: '.75rem', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginBottom: '.5rem', alignItems: 'center' }}>
            <input
              type="email"
              placeholder={t.restrictions.email_ph}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
              style={{ flex: 1, minWidth: '200px', fontSize: '.85rem', padding: '.4rem .5rem' }}
              autoFocus
            />
            <select
              value={form.direction}
              onChange={(e) => setForm({ ...form, direction: e.target.value })}
              style={{ fontSize: '.85rem', padding: '.4rem .5rem' }}
            >
              <option value="send">🚫 {t.restrictions.send}</option>
              <option value="receive">🚫 {t.restrictions.receive}</option>
            </select>
          </div>
          <div style={{ display: 'flex', gap: '.5rem' }}>
            <button onClick={handleAdd} style={{ fontSize: '.85rem' }}>
              {t.common.save}
            </button>
            <button onClick={() => setShowForm(false)} style={{ fontSize: '.85rem' }}>
              {t.common.cancel}
            </button>
          </div>
        </div>
      )}

      {loading && <p>{t.common.loading}</p>}
      {error && <p style={{ color: 'var(--color-warn, #f59e0b)' }}>{error}</p>}

      {!loading && !hasRestrictions && !error && (
        <p style={{ opacity: .5 }}>{t.restrictions.no_restrictions}</p>
      )}

      {/* Send restrictions */}
      {sendRestricted.length > 0 && (
        <div className="panel" style={{ padding: '.75rem', marginBottom: '.75rem' }}>
          <div style={{ fontWeight: 600, marginBottom: '.5rem', display: 'flex', alignItems: 'center', gap: '.5rem' }}>
            <span style={{
              fontSize: '.75rem',
              padding: '.15rem .5rem',
              borderRadius: '.2rem',
              background: 'rgba(239,68,68,.15)',
              color: '#ef4444',
            }}>
              {t.restrictions.send_restricted}
            </span>
            <span style={{ fontSize: '.8rem', opacity: .6 }}>({sendRestricted.length})</span>
          </div>
          {sendRestricted.map((email) => (
            <div key={email} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '.25rem 0', gap: '.5rem' }}>
              <code style={{ fontSize: '.85rem' }}>{email}</code>
              <button
                onClick={() => handleRemove(email, 'send')}
                style={{ fontSize: '.75rem', padding: '.2rem .5rem', color: '#22c55e' }}
              >
                ✅ {t.restrictions.send}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Receive restrictions */}
      {receiveRestricted.length > 0 && (
        <div className="panel" style={{ padding: '.75rem' }}>
          <div style={{ fontWeight: 600, marginBottom: '.5rem', display: 'flex', alignItems: 'center', gap: '.5rem' }}>
            <span style={{
              fontSize: '.75rem',
              padding: '.15rem .5rem',
              borderRadius: '.2rem',
              background: 'rgba(239,68,68,.15)',
              color: '#ef4444',
            }}>
              {t.restrictions.receive_restricted}
            </span>
            <span style={{ fontSize: '.8rem', opacity: .6 }}>({receiveRestricted.length})</span>
          </div>
          {receiveRestricted.map((email) => (
            <div key={email} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '.25rem 0', gap: '.5rem' }}>
              <code style={{ fontSize: '.85rem' }}>{email}</code>
              <button
                onClick={() => handleRemove(email, 'receive')}
                style={{ fontSize: '.75rem', padding: '.2rem .5rem', color: '#22c55e' }}
              >
                ✅ {t.restrictions.receive}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
