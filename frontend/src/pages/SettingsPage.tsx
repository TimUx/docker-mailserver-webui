import { useCallback, useEffect, useState } from 'react';
import { api, csrfHeaders, extractDetail } from '../api/client';
import { useAuth } from '../contexts/auth';
import { useToast } from '../components/Toast';
import { IconEye, IconEyeOff } from '../components/Icons';
import { useTranslation } from '../i18n';
import { useRefreshListener } from '../hooks/useRefreshListener';

const LABELS: Record<string, string> = {
  dms_container_name: 'Mail Server Container Name',
  dms_setup_path: 'DMS Setup Command Path',
  rspamd_container_name: 'Rspamd Container Name',
  redis_container_name: 'Redis Container Name',
  clamav_container_name: 'ClamAV Container Name',
  rspamd_controller_url: 'Rspamd Controller URL',
  rspamd_controller_password: 'Rspamd Controller Password',
  rspamd_web_host: 'Rspamd Web Host',
  mail_log_path: 'Mail Log Path',
  imapsync_log_path: 'IMAP Sync Log Path',
  webui_log_path: 'WebUI Log Path',
  scheduler_timezone: 'Scheduler Timezone',
  cors_origins: 'CORS Origins (comma-separated)',
  admin_email: 'Admin E-Mail',
  cookie_secure: 'Secure Cookie (true/false)',
  access_token_minutes: 'Session Duration (minutes)',
  mailserver_env_path: 'mailserver.env Path',
};

const PASSWORD_FIELDS = new Set(['rspamd_controller_password']);

type SaveState = 'idle' | 'saving' | 'saved' | 'error';
type SettingsTab = 'app' | 'email' | 'password' | 'totp' | 'dovecot_master';

// ── DMS env types ──────────────────────────────────────────────────────────
type DmsEnvField = {
  key: string;
  type: 'bool' | 'text' | 'select';
  default: string;
  group: string;
  label: string;
  options?: string[];
};

export function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>('app');
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwState, setPwState] = useState<SaveState>('idle');
  const [pwError, setPwError] = useState('');
  const [showPwFields, setShowPwFields] = useState<Record<string, boolean>>({});
  const [totpSetup, setTotpSetup] = useState<{ secret: string; qr_code: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpVerifying, setTotpVerifying] = useState(false);
  const csrf = useAuth((s) => s.csrfToken);
  const user = useAuth((s) => s.user);
  const setAuth = useAuth((s) => s.setAuth);
  const toast = useToast((s) => s.add);
  const { t } = useTranslation();

  // DMS env state
  const [dmsEnvSchema, setDmsEnvSchema] = useState<DmsEnvField[]>([]);
  const [dmsEnvValues, setDmsEnvValues] = useState<Record<string, string>>({});
  const [dmsEnvPath, setDmsEnvPath] = useState('');
  const [dmsEnvOutdated, setDmsEnvOutdated] = useState<{ key: string; use: string }[]>([]);
  const [dmsEnvSaveState, setDmsEnvSaveState] = useState<SaveState>('idle');
  const [dmsEnvError, setDmsEnvError] = useState('');

  // Dovecot master users state
  const [masterUsers, setMasterUsers] = useState<string[]>([]);
  const [masterLoading, setMasterLoading] = useState(true);
  const [masterError, setMasterError] = useState('');
  const [masterToast, setMasterToast] = useState('');
  const [masterUsername, setMasterUsername] = useState('');
  const [masterPassword, setMasterPassword] = useState('');
  const [masterAdding, setMasterAdding] = useState(false);
  const [masterEditUser, setMasterEditUser] = useState('');
  const [masterEditPass, setMasterEditPass] = useState('');
  const [masterUpdating, setMasterUpdating] = useState(false);

  const loadMasterUsers = useCallback(() => {
    setMasterLoading(true);
    api.get('/dovecot-master')
      .then((r) => { setMasterUsers(r.data.users); setMasterError(''); })
      .catch(() => setMasterError(t.dovecot_master.failed_load))
      .finally(() => setMasterLoading(false));
  }, [t]);

  const masterFlash = (msg: string) => { setMasterToast(msg); setTimeout(() => setMasterToast(''), 3000); };

  const handleMasterAdd = () => {
    if (!masterUsername.trim() || !masterPassword.trim()) return;
    setMasterAdding(true);
    api.post('/dovecot-master', { username: masterUsername.trim(), password: masterPassword.trim() }, { headers: csrfHeaders(csrf) })
      .then(() => { masterFlash(t.dovecot_master.added); setMasterUsername(''); setMasterPassword(''); loadMasterUsers(); })
      .catch(() => masterFlash(t.dovecot_master.failed_add))
      .finally(() => setMasterAdding(false));
  };

  const handleMasterUpdate = () => {
    if (!masterEditUser || !masterEditPass.trim()) return;
    setMasterUpdating(true);
    api.put('/dovecot-master', { username: masterEditUser, password: masterEditPass.trim() }, { headers: csrfHeaders(csrf) })
      .then(() => { masterFlash(t.dovecot_master.updated); setMasterEditUser(''); setMasterEditPass(''); })
      .catch(() => masterFlash(t.dovecot_master.failed_update))
      .finally(() => setMasterUpdating(false));
  };

  const handleMasterDelete = (u: string) => {
    if (!confirm(t.dovecot_master.delete_confirm(u))) return;
    api.delete('/dovecot-master', { data: { username: u }, headers: csrfHeaders(csrf) })
      .then(() => { masterFlash(t.dovecot_master.deleted); loadMasterUsers(); })
      .catch(() => masterFlash(t.dovecot_master.failed_delete));
  };

  const load = useCallback(() => {
    api.get('/settings/').then((r) => setSettings(r.data)).catch(() => undefined);
    api.get('/settings/dms-env')
      .then((r) => {
        setDmsEnvSchema(r.data.schema ?? []);
        setDmsEnvValues(r.data.values ?? {});
        setDmsEnvPath(r.data.path ?? '');
        setDmsEnvOutdated(r.data.outdated ?? []);
        setDmsEnvError('');
      })
      .catch(() => setDmsEnvError('Could not read mailserver.env — make sure the path is correct and the file is mounted into the container.'));
    loadMasterUsers();
  }, [loadMasterUsers]);

  useEffect(() => { load(); }, [load]);
  useRefreshListener(load);

  const save = async () => {
    setSaveState('saving');
    try {
      await api.put('/settings/', { settings }, { headers: csrfHeaders(csrf) });
      setSaveState('saved');
      setTimeout(() => setSaveState('idle'), 3000);
    } catch {
      setSaveState('error');
      setTimeout(() => setSaveState('idle'), 4000);
    }
  };

  const saveDmsEnv = async () => {
    setDmsEnvSaveState('saving');
    try {
      await api.put('/settings/dms-env', { settings: dmsEnvValues }, { headers: csrfHeaders(csrf) });
      setDmsEnvSaveState('saved');
      setTimeout(() => setDmsEnvSaveState('idle'), 3000);
    } catch (e: any) {
      setDmsEnvError(e?.response?.data?.detail ?? t.common.save_failed);
      setDmsEnvSaveState('error');
      setTimeout(() => setDmsEnvSaveState('idle'), 4000);
    }
  };

  const setDmsEnvField = (key: string, value: string) =>
    setDmsEnvValues((prev) => ({ ...prev, [key]: value }));

  const changePassword = async () => {
    setPwError('');
    setPwState('saving');
    try {
      await api.put('/auth/password', { current_password: currentPw, new_password: newPw }, { headers: csrfHeaders(csrf) });
      setPwState('saved');
      setCurrentPw('');
      setNewPw('');
      setTimeout(() => setPwState('idle'), 3000);
    } catch (e: any) {
      setPwError(e?.response?.data?.detail ?? t.settings.failed_change_password);
      setPwState('error');
      setTimeout(() => setPwState('idle'), 4000);
    }
  };

  // Group DMS env fields by their "group" property
  const dmsGroups = dmsEnvSchema.reduce<Record<string, DmsEnvField[]>>((acc, field) => {
    (acc[field.group] ??= []).push(field);
    return acc;
  }, {});

  const setupTotp = async () => {
    try {
      const { data } = await api.post('/auth/totp/setup', {}, { headers: csrfHeaders(csrf) });
      setTotpSetup(data);
      setTotpCode('');
    } catch (e: any) {
      toast(extractDetail(e, t.settings.totp_setup_failed));
    }
  };

  const verifyTotp = async () => {
    setTotpVerifying(true);
    try {
      await api.post('/auth/totp/verify', { code: totpCode }, { headers: csrfHeaders(csrf) });
      toast(t.settings.totp_enabled);
      setTotpSetup(null);
      setTotpCode('');
      if (user && csrf) setAuth({ ...user, totp_enabled: true }, csrf);
    } catch (e: any) {
      toast(extractDetail(e, t.settings.totp_invalid_code));
    } finally {
      setTotpVerifying(false);
    }
  };

  const disableTotp = async () => {
    try {
      await api.post('/auth/totp/disable', {}, { headers: csrfHeaders(csrf) });
      toast(t.settings.totp_disabled);
      if (user && csrf) setAuth({ ...user, totp_enabled: false }, csrf);
    } catch (e: any) {
      toast(extractDetail(e, t.common.save_failed));
    }
  };

  const TABS: { key: SettingsTab; label: string }[] = [
    { key: 'app', label: t.settings.app_tab },
    { key: 'email', label: t.settings.email_tab },
    { key: 'dovecot_master', label: t.settings.dovecot_master_tab },
    { key: 'password', label: t.settings.password_tab },
    { key: 'totp', label: t.settings.totp_tab },
  ];

  return (
    <div className="panel">
      <h1>{t.settings.title}</h1>

      {/* Tab navigation */}
      <div className="domain-tabs" style={{ marginTop: '.75rem' }}>
        {TABS.map((tab) => (
          <button
            key={tab.key}
            className={`domain-tab${activeTab === tab.key ? ' active' : ''}`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Application Settings ─────────────────────────────────────────── */}
      {activeTab === 'app' && (
        <>
          <p>{t.settings.app_desc}</p>
          <table className="settings-form" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              {Object.entries(LABELS).map(([key, label]) => (
                <tr key={key} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '.5rem .75rem .5rem 0', opacity: .75, width: '40%' }}>
                    <label htmlFor={key}>{label}</label>
                  </td>
                  <td style={{ padding: '.5rem 0' }}>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      <input
                        id={key}
                        type={PASSWORD_FIELDS.has(key) && !showPwFields[key] ? 'password' : 'text'}
                        value={settings[key] ?? ''}
                        onChange={(e) => setSettings({ ...settings, [key]: e.target.value })}
                        style={{ width: '100%', boxSizing: 'border-box' }}
                      />
                      {PASSWORD_FIELDS.has(key) && (
                        <button
                          type="button"
                          title={showPwFields[key] ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPwFields((prev) => ({ ...prev, [key]: !prev[key] }))}
                          style={{ flexShrink: 0 }}
                        >
                          {showPwFields[key] ? <IconEyeOff size={14} /> : <IconEye size={14} />}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: '1rem', display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <button onClick={save} disabled={saveState === 'saving'}>
              {saveState === 'saving' ? t.settings.saving : t.settings.save_settings}
            </button>
            {saveState === 'saved' && <span style={{ color: 'var(--color-ok, #22c55e)' }}>{t.settings.settings_saved}</span>}
            {saveState === 'error' && <span style={{ color: 'var(--color-warn, #f59e0b)' }}>{t.settings.save_failed}</span>}
          </div>
        </>
      )}

      {/* ── Email Settings (DMS mailserver.env) ─────────────────────────── */}
      {activeTab === 'email' && (
        <>
          <p style={{ fontSize: '.9rem', opacity: .8 }}>{t.settings.email_desc(dmsEnvPath || 'mailserver.env')}</p>
          {dmsEnvOutdated.length > 0 && (
            <div style={{ color: 'var(--color-warn, #f59e0b)', fontSize: '.9rem' }}>
              <p>{t.settings.env_outdated}</p>
              <ul>
                {dmsEnvOutdated.map((v) => <li key={v.key}><code>{v.key}</code>{v.use && <> → <code>{v.use}</code></>}</li>)}
              </ul>
            </div>
          )}
          {dmsEnvError && (
            <p style={{ color: 'var(--color-warn, #f59e0b)', fontSize: '.9rem' }}>{dmsEnvError}</p>
          )}

          {Object.entries(dmsGroups).map(([group, fields]) => (
            <div key={group} style={{ marginBottom: '1.25rem' }}>
              <h3 style={{ marginBottom: '.5rem', fontSize: '1rem', opacity: .85 }}>{group}</h3>
              <table className="settings-form" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <tbody>
                  {fields.map((field) => {
                    const value = dmsEnvValues[field.key] ?? field.default;
                    return (
                      <tr key={field.key} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '.4rem .75rem .4rem 0', opacity: .75, width: '40%' }}>
                          <label htmlFor={`dmsenv-${field.key}`}>{field.label}</label>
                          <span style={{ marginLeft: '.4rem', fontSize: '.75rem', opacity: .55, fontFamily: 'monospace' }}>
                            {field.key}
                          </span>
                        </td>
                        <td style={{ padding: '.4rem 0' }}>
                          {field.type === 'bool' ? (
                            <input
                              id={`dmsenv-${field.key}`}
                              type="checkbox"
                              checked={value === '1'}
                              onChange={(e) => setDmsEnvField(field.key, e.target.checked ? '1' : '0')}
                            />
                          ) : field.type === 'select' && field.options ? (
                            <select
                              id={`dmsenv-${field.key}`}
                              value={value}
                              onChange={(e) => setDmsEnvField(field.key, e.target.value)}
                              style={{ width: '100%', boxSizing: 'border-box' }}
                            >
                              {field.options.map((opt) => (
                                <option key={opt} value={opt}>{opt || '(not set)'}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              id={`dmsenv-${field.key}`}
                              type="text"
                              value={value}
                              onChange={(e) => setDmsEnvField(field.key, e.target.value)}
                              style={{ width: '100%', boxSizing: 'border-box' }}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}

          <div style={{ marginTop: '.5rem', display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <button onClick={saveDmsEnv} disabled={dmsEnvSaveState === 'saving'}>
              {dmsEnvSaveState === 'saving' ? t.settings.saving : t.settings.save_mail_config}
            </button>
            {dmsEnvSaveState === 'saved' && <span style={{ color: 'var(--color-ok, #22c55e)' }}>{t.settings.mail_config_saved}</span>}
            {dmsEnvSaveState === 'error' && <span style={{ color: 'var(--color-warn, #f59e0b)' }}>{t.settings.save_failed}</span>}
          </div>
        </>
      )}

      {/* ── Dovecot Master Users ──────────────────────────────────────────── */}
      {activeTab === 'dovecot_master' && (
        <>
          <p style={{ fontSize: '.9rem', opacity: .8 }}>{t.dovecot_master.desc}</p>

          {masterToast && <div className="toast">{masterToast}</div>}

          <div className="card" style={{ marginBottom: 16 }}>
            <h3 style={{ margin: '0 0 12px' }}>{t.dovecot_master.add_user}</h3>
            <div className="form-row">
              <input
                placeholder={t.dovecot_master.username_ph}
                value={masterUsername}
                onChange={(e) => setMasterUsername(e.target.value)}
              />
              <input
                type="password"
                placeholder={t.dovecot_master.password_ph}
                value={masterPassword}
                onChange={(e) => setMasterPassword(e.target.value)}
              />
              <button className="btn-primary" onClick={handleMasterAdd} disabled={masterAdding || !masterUsername.trim() || !masterPassword.trim()}>
                {masterAdding ? t.common.loading : t.common.add}
              </button>
            </div>
          </div>

          {masterError && <p className="error-text">{masterError}</p>}
          {masterLoading && <p>{t.common.loading}</p>}

          {!masterLoading && masterUsers.length === 0 && !masterError && (
            <p className="muted">{t.dovecot_master.no_users}</p>
          )}

          {masterUsers.length > 0 && (
            <div className="card">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t.dovecot_master.username}</th>
                    <th style={{ width: 220 }}>{t.common.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {masterUsers.map((u) => (
                    <tr key={u}>
                      <td><strong>{u}</strong></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                          {masterEditUser === u ? (
                            <>
                              <input
                                type="password"
                                placeholder={t.dovecot_master.new_password_ph}
                                value={masterEditPass}
                                onChange={(e) => setMasterEditPass(e.target.value)}
                                style={{ width: 140 }}
                              />
                              <button className="btn-sm" onClick={handleMasterUpdate} disabled={masterUpdating || !masterEditPass.trim()}>
                                {masterUpdating ? '…' : t.common.save}
                              </button>
                              <button className="btn-sm" onClick={() => { setMasterEditUser(''); setMasterEditPass(''); }}>
                                {t.common.cancel}
                              </button>
                            </>
                          ) : (
                            <>
                              <button className="btn-sm" onClick={() => { setMasterEditUser(u); setMasterEditPass(''); }}>
                                {t.dovecot_master.change_password}
                              </button>
                              <button className="btn-danger-sm" onClick={() => handleMasterDelete(u)}>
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
        </>
      )}

      {/* ── Change Admin Password ────────────────────────────────────────── */}
      {activeTab === 'password' && (
        <>
          <p style={{ fontSize: '.9rem', opacity: .8 }}>{t.settings.change_password_desc}</p>
          <div className="row" style={{ flexDirection: 'column', gap: '.5rem', maxWidth: '360px' }}>
            <input
              type="password"
              placeholder={t.settings.current_password_ph}
              value={currentPw}
              onChange={(e) => setCurrentPw(e.target.value)}
              style={{ width: '100%', boxSizing: 'border-box' }}
            />
            <input
              type="password"
              placeholder={t.settings.new_password_ph}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              style={{ width: '100%', boxSizing: 'border-box' }}
            />
            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
              <button onClick={changePassword} disabled={pwState === 'saving' || !currentPw || newPw.length < 8}>
                {pwState === 'saving' ? t.settings.saving : t.settings.change_password}
              </button>
              {pwState === 'saved' && <span style={{ color: 'var(--color-ok, #22c55e)' }}>{t.settings.password_changed}</span>}
              {pwState === 'error' && <span style={{ color: 'var(--color-warn, #f59e0b)' }}>✘ {pwError}</span>}
            </div>
          </div>
        </>
      )}

      {/* ── Two-Factor Authentication (TOTP) ────────────────────────────── */}
      {activeTab === 'totp' && (
        <>
          <p style={{ fontSize: '.9rem', opacity: .8 }}>{t.settings.totp_desc}</p>
          {user?.totp_enabled ? (
            <div>
              <p style={{ color: 'var(--color-ok, #22c55e)', fontWeight: 600, marginBottom: '1rem' }}>
                {t.settings.totp_active}
              </p>
              <button onClick={disableTotp} style={{ background: '#ef4444', color: '#fff' }}>
                {t.settings.totp_disable}
              </button>
            </div>
          ) : totpSetup ? (
            <div style={{ maxWidth: '360px' }}>
              <p style={{ fontSize: '.9rem', marginBottom: '.75rem' }}>{t.settings.totp_scan_qr}</p>
              <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
                <img src={totpSetup.qr_code} alt="TOTP QR Code" style={{ maxWidth: '200px', borderRadius: '.5rem' }} />
              </div>
              <p style={{ fontSize: '.8rem', opacity: .7, wordBreak: 'break-all', marginBottom: '1rem', fontFamily: 'monospace' }}>
                {t.settings.totp_manual_key}: {totpSetup.secret}
              </p>
              <div className="row" style={{ gap: '.5rem' }}>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  style={{ flex: 1 }}
                />
                <button onClick={verifyTotp} disabled={totpVerifying || totpCode.length !== 6}>
                  {totpVerifying ? t.common.loading : t.settings.totp_verify}
                </button>
              </div>
            </div>
          ) : (
            <button onClick={setupTotp}>{t.settings.totp_setup}</button>
          )}
        </>
      )}
    </div>
  );
}

