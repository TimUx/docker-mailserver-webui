import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from '../i18n';
import { api, csrfHeaders } from '../api/client';
import { useAuth } from '../contexts/auth';

export function DovecotMasterPage() {
  const { t } = useTranslation();
  const csrf = useAuth((s) => s.csrfToken);
  const [users, setUsers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [adding, setAdding] = useState(false);
  const [editUser, setEditUser] = useState('');
  const [editPass, setEditPass] = useState('');
  const [updating, setUpdating] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    api.get('/dovecot-master')
      .then((r) => { setUsers(r.data.users); setError(''); })
      .catch(() => setError(t.dovecot_master.failed_load))
      .finally(() => setLoading(false));
  }, [t]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const h = () => load();
    window.addEventListener('dms-refresh', h);
    return () => window.removeEventListener('dms-refresh', h);
  }, [load]);

  const flash = (msg: string) => { setToast(msg); setTimeout(() => setToast(''), 3000); };

  const handleAdd = () => {
    if (!username.trim() || !password.trim()) return;
    setAdding(true);
    api.post('/dovecot-master', { username: username.trim(), password: password.trim() }, { headers: csrfHeaders(csrf) })
      .then(() => { flash(t.dovecot_master.added); setUsername(''); setPassword(''); load(); })
      .catch(() => flash(t.dovecot_master.failed_add))
      .finally(() => setAdding(false));
  };

  const handleUpdate = () => {
    if (!editUser || !editPass.trim()) return;
    setUpdating(true);
    api.put('/dovecot-master', { username: editUser, password: editPass.trim() }, { headers: csrfHeaders(csrf) })
      .then(() => { flash(t.dovecot_master.updated); setEditUser(''); setEditPass(''); })
      .catch(() => flash(t.dovecot_master.failed_update))
      .finally(() => setUpdating(false));
  };

  const handleDelete = (user: string) => {
    if (!confirm(t.dovecot_master.delete_confirm(user))) return;
    api.delete('/dovecot-master', { data: { username: user }, headers: csrfHeaders(csrf) })
      .then(() => { flash(t.dovecot_master.deleted); load(); })
      .catch(() => flash(t.dovecot_master.failed_delete));
  };

  return (
    <section>
      <h2>{t.dovecot_master.title}</h2>
      <p className="page-desc">{t.dovecot_master.desc}</p>

      {toast && <div className="toast">{toast}</div>}

      {/* Add form */}
      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ margin: '0 0 12px' }}>{t.dovecot_master.add_user}</h3>
        <div className="form-row">
          <input
            placeholder={t.dovecot_master.username_ph}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <input
            type="password"
            placeholder={t.dovecot_master.password_ph}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button className="btn-primary" onClick={handleAdd} disabled={adding || !username.trim() || !password.trim()}>
            {adding ? t.common.loading : t.common.add}
          </button>
        </div>
      </div>

      {error && <p className="error-text">{error}</p>}
      {loading && <p>{t.common.loading}</p>}

      {!loading && users.length === 0 && !error && (
        <p className="muted">{t.dovecot_master.no_users}</p>
      )}

      {users.length > 0 && (
        <div className="card">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t.dovecot_master.username}</th>
                <th style={{ width: 220 }}>{t.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u}>
                  <td><strong>{u}</strong></td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      {editUser === u ? (
                        <>
                          <input
                            type="password"
                            placeholder={t.dovecot_master.new_password_ph}
                            value={editPass}
                            onChange={(e) => setEditPass(e.target.value)}
                            style={{ width: 140 }}
                          />
                          <button className="btn-sm" onClick={handleUpdate} disabled={updating || !editPass.trim()}>
                            {updating ? '…' : t.common.save}
                          </button>
                          <button className="btn-sm" onClick={() => { setEditUser(''); setEditPass(''); }}>
                            {t.common.cancel}
                          </button>
                        </>
                      ) : (
                        <>
                          <button className="btn-sm" onClick={() => { setEditUser(u); setEditPass(''); }}>
                            {t.dovecot_master.change_password}
                          </button>
                          <button className="btn-danger-sm" onClick={() => handleDelete(u)}>
                            {t.common.delete}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
