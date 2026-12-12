import { useCallback, useEffect, useState } from 'react';
import { api, csrfHeaders } from '../api/client';
import { useAuth } from '../contexts/auth';
import { useTranslation } from '../i18n';
import { useRefreshListener } from '../hooks/useRefreshListener';

type RspamdTab = 'overview' | 'history' | 'learn' | 'maps';

type StatData = {
  scanned?: number;
  spam_count?: number;
  ham_count?: number;
  connections?: number;
  uptime?: number;
  version?: string;
  error?: string;
};

type HistoryRow = {
  unix_time: number;
  sender_smtp: string;
  rcpt_smtp: string[];
  subject: string;
  score: number;
  action: string;
  ip: string;
  size: number;
  required_score: number;
};

type RspamdMap = {
  map: number;
  uri: string;
  description: string;
  editable: boolean;
};

const ACTION_COLORS: Record<string, string> = {
  'no action': 'var(--color-ok, #22c55e)',
  'greylist': 'var(--color-warn, #f59e0b)',
  'add header': 'var(--color-warn, #f59e0b)',
  'rewrite subject': 'var(--color-warn, #f59e0b)',
  'soft reject': 'var(--color-error, #ef4444)',
  'reject': 'var(--color-error, #ef4444)',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function scoreColor(score: number, required: number): string {
  if (score >= required) return 'var(--color-error, #ef4444)';
  if (score >= required * 0.5) return 'var(--color-warn, #f59e0b)';
  if (score <= 0) return 'var(--color-ok, #22c55e)';
  return 'var(--fg)';
}

export function RspamdPage() {
  const [tab, setTab] = useState<RspamdTab>('overview');
  const [stat, setStat] = useState<StatData | null>(null);
  const [actions, setActions] = useState<Record<string, number>>({});
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [historyOffset, setHistoryOffset] = useState(0);
  const [maps, setMaps] = useState<RspamdMap[]>([]);
  const [editingMap, setEditingMap] = useState<number | null>(null);
  const [mapContent, setMapContent] = useState('');
  const [mapSaving, setMapSaving] = useState(false);
  const [learnMsg, setLearnMsg] = useState('');
  const [learnStatus, setLearnStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const csrf = useAuth((s) => s.csrfToken);
  const { t } = useTranslation();

  const loadOverview = useCallback(() => {
    setLoading(true);
    Promise.all([
      api.get('/rspamd/stat').catch(() => ({ data: { error: 'unavailable' } })),
      api.get('/rspamd/actions').catch(() => ({ data: {} })),
    ]).then(([statRes, actRes]) => {
      setStat(statRes.data);
      if (!actRes.data.error) setActions(actRes.data);
      setLoading(false);
    });
  }, []);

  const loadHistory = useCallback((offset = 0) => {
    api.get(`/rspamd/history?limit=50&offset=${offset}`)
      .then((r) => {
        const rows = r.data?.rows ?? [];
        if (offset === 0) {
          setHistory(rows);
        } else {
          setHistory((prev) => [...prev, ...rows]);
        }
        setHistoryOffset(offset + rows.length);
      })
      .catch(() => undefined);
  }, []);

  const loadMaps = useCallback(() => {
    api.get('/rspamd/maps')
      .then((r) => {
        if (Array.isArray(r.data)) setMaps(r.data);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useRefreshListener(() => {
    if (tab === 'overview') loadOverview();
    else if (tab === 'history') loadHistory(0);
    else if (tab === 'maps') loadMaps();
  });

  useEffect(() => {
    if (tab === 'history' && history.length === 0) loadHistory(0);
    if (tab === 'maps' && maps.length === 0) loadMaps();
  }, [tab, history.length, maps.length, loadHistory, loadMaps]);

  const handleLearn = async (type: 'spam' | 'ham') => {
    if (!learnMsg.trim()) return;
    setLearnStatus('');
    try {
      const res = await api.post(`/rspamd/learn/${type}`, learnMsg, {
        headers: { ...csrfHeaders(csrf), 'Content-Type': 'application/octet-stream' },
      });
      if (res.data?.success === false) {
        setLearnStatus(t.rspamd.learn_failed + ': ' + (res.data.error || ''));
      } else {
        setLearnStatus(type === 'spam' ? t.rspamd.learned_spam : t.rspamd.learned_ham);
        setLearnMsg('');
      }
    } catch {
      setLearnStatus(t.rspamd.learn_failed);
    }
  };

  const handleEditMap = async (mapId: number) => {
    setEditingMap(mapId);
    setMapContent('');
    try {
      const res = await api.get(`/rspamd/maps/${mapId}`);
      setMapContent(res.data?.content ?? '');
    } catch {
      setMapContent('');
    }
  };

  const handleSaveMap = async () => {
    if (editingMap === null) return;
    setMapSaving(true);
    try {
      await api.put(`/rspamd/maps/${editingMap}`, mapContent, {
        headers: { ...csrfHeaders(csrf), 'Content-Type': 'text/plain' },
      });
      setLearnStatus(t.rspamd.map_saved);
      setEditingMap(null);
    } catch {
      setLearnStatus(t.rspamd.map_save_failed);
    }
    setMapSaving(false);
  };

  const TABS: [RspamdTab, string][] = [
    ['overview', t.rspamd.tab_overview],
    ['history', t.rspamd.tab_history],
    ['learn', t.rspamd.tab_learn],
    ['maps', t.rspamd.tab_maps],
  ];

  return (
    <div className="panel">
      <h1>{t.rspamd.title}</h1>
      <p>{t.rspamd.desc}</p>

      <div className="tabs" style={{ marginBottom: '1rem' }}>
        {TABS.map(([key, label]) => (
          <button
            key={key}
            className={`tab-btn${tab === key ? ' active' : ''}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {tab === 'overview' && (
        <>
          {stat?.error ? (
            <p style={{ opacity: .7 }}>{t.rspamd.unavailable(stat.error)}</p>
          ) : loading ? (
            <p style={{ opacity: .6 }}>{t.common.loading}</p>
          ) : stat ? (
            <>
              <div className="stats-grid">
                <div className="stat-card">
                  {t.rspamd.scanned}<strong>{stat.scanned?.toLocaleString() ?? '—'}</strong>
                </div>
                <div className="stat-card">
                  {t.rspamd.spam}<strong style={{ color: 'var(--color-error, #ef4444)' }}>{stat.spam_count?.toLocaleString() ?? '—'}</strong>
                </div>
                <div className="stat-card">
                  {t.rspamd.ham}<strong style={{ color: 'var(--color-ok, #22c55e)' }}>{stat.ham_count?.toLocaleString() ?? '—'}</strong>
                </div>
                <div className="stat-card">
                  {t.rspamd.connections}<strong>{stat.connections?.toLocaleString() ?? '—'}</strong>
                </div>
                {stat.uptime !== undefined && (
                  <div className="stat-card">
                    {t.rspamd.uptime}<strong>{formatUptime(stat.uptime)}</strong>
                  </div>
                )}
                {stat.version && (
                  <div className="stat-card">
                    {t.rspamd.version}<strong>{stat.version}</strong>
                  </div>
                )}
              </div>

              {Object.keys(actions).length > 0 && (
                <>
                  <h3 style={{ marginTop: '1.5rem' }}>{t.rspamd.actions_breakdown}</h3>
                  <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '.5rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border)' }}>
                        <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.rspamd.action_col}</th>
                        <th style={{ textAlign: 'right', padding: '.35rem .5rem' }}>{t.rspamd.count_col}</th>
                        <th style={{ textAlign: 'right', padding: '.35rem .5rem', width: '40%' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(actions).map(([action, count]) => {
                        const total = Object.values(actions).reduce((a, b) => a + b, 0);
                        const pct = total > 0 ? (count / total * 100) : 0;
                        return (
                          <tr key={action} style={{ borderBottom: '1px solid var(--border)' }}>
                            <td style={{ padding: '.35rem .5rem', fontFamily: 'monospace', fontSize: '.85rem' }}>
                              <span style={{ color: ACTION_COLORS[action] ?? 'var(--fg)' }}>{action}</span>
                            </td>
                            <td style={{ padding: '.35rem .5rem', textAlign: 'right' }}>{count.toLocaleString()}</td>
                            <td style={{ padding: '.35rem .5rem' }}>
                              <div style={{ background: 'var(--surface-2, #1e293b)', borderRadius: 4, height: 8, overflow: 'hidden' }}>
                                <div style={{ width: `${pct}%`, height: '100%', background: ACTION_COLORS[action] ?? 'var(--accent)', borderRadius: 4, transition: 'width .3s' }} />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </>
              )}
            </>
          ) : (
            <p style={{ opacity: .6 }}>{t.rspamd.no_data}</p>
          )}
        </>
      )}

      {/* History Tab */}
      {tab === 'history' && (
        <>
          <p style={{ opacity: .75, marginBottom: '.5rem' }}>{t.rspamd.history_desc}</p>
          {history.length === 0 ? (
            <p style={{ opacity: .6 }}>{t.rspamd.no_history}</p>
          ) : (
            <>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 800 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border)' }}>
                      <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.rspamd.time_col}</th>
                      <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.rspamd.sender_col}</th>
                      <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.rspamd.recipient_col}</th>
                      <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.rspamd.subject_col}</th>
                      <th style={{ textAlign: 'right', padding: '.35rem .5rem' }}>{t.rspamd.score_col}</th>
                      <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.rspamd.action}</th>
                      <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.rspamd.ip_col}</th>
                      <th style={{ textAlign: 'right', padding: '.35rem .5rem' }}>{t.rspamd.size_col}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((row, i) => (
                      <tr key={`${row.unix_time}-${i}`} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '.35rem .5rem', fontSize: '.82rem', whiteSpace: 'nowrap', opacity: .75 }}>
                          {new Date(row.unix_time * 1000).toLocaleString()}
                        </td>
                        <td style={{ padding: '.35rem .5rem', fontFamily: 'monospace', fontSize: '.82rem', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                          title={row.sender_smtp}>{row.sender_smtp || '—'}</td>
                        <td style={{ padding: '.35rem .5rem', fontFamily: 'monospace', fontSize: '.82rem', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                          title={Array.isArray(row.rcpt_smtp) ? row.rcpt_smtp.join(', ') : String(row.rcpt_smtp)}>
                          {Array.isArray(row.rcpt_smtp) ? row.rcpt_smtp.join(', ') : String(row.rcpt_smtp)}
                        </td>
                        <td style={{ padding: '.35rem .5rem', fontSize: '.82rem', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                          title={row.subject}>{row.subject || '—'}</td>
                        <td style={{ padding: '.35rem .5rem', textAlign: 'right', fontFamily: 'monospace', fontWeight: 600, color: scoreColor(row.score, row.required_score) }}>
                          {row.score?.toFixed(2)}
                        </td>
                        <td style={{ padding: '.35rem .5rem', fontSize: '.85rem' }}>
                          <span style={{ color: ACTION_COLORS[row.action] ?? 'var(--fg)' }}>{row.action}</span>
                        </td>
                        <td style={{ padding: '.35rem .5rem', fontFamily: 'monospace', fontSize: '.82rem', opacity: .75 }}>{row.ip || '—'}</td>
                        <td style={{ padding: '.35rem .5rem', textAlign: 'right', fontSize: '.82rem', opacity: .75 }}>{formatBytes(row.size)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={{ marginTop: '.75rem', textAlign: 'center' }}>
                <button onClick={() => loadHistory(historyOffset)}>{t.rspamd.load_more}</button>
              </div>
            </>
          )}
        </>
      )}

      {/* Learn Tab */}
      {tab === 'learn' && (
        <>
          <p style={{ opacity: .75, marginBottom: '.75rem' }}>{t.rspamd.learn_desc}</p>
          <textarea
            value={learnMsg}
            onChange={(e) => setLearnMsg(e.target.value)}
            placeholder={t.rspamd.paste_message}
            rows={12}
            style={{ width: '100%', fontFamily: 'monospace', fontSize: '.82rem', resize: 'vertical', marginBottom: '.5rem' }}
          />
          <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
            <button onClick={() => handleLearn('spam')} disabled={!learnMsg.trim()} style={{ background: 'var(--color-error, #ef4444)', color: '#fff' }}>
              {t.rspamd.learn_spam}
            </button>
            <button onClick={() => handleLearn('ham')} disabled={!learnMsg.trim()} style={{ background: 'var(--color-ok, #22c55e)', color: '#fff' }}>
              {t.rspamd.learn_ham}
            </button>
          </div>
          {learnStatus && <p style={{ marginTop: '.5rem', opacity: .85 }}>{learnStatus}</p>}
        </>
      )}

      {/* Maps Tab */}
      {tab === 'maps' && (
        <>
          <p style={{ opacity: .75, marginBottom: '.75rem' }}>{t.rspamd.maps_desc}</p>
          {maps.length === 0 ? (
            <p style={{ opacity: .6 }}>{t.rspamd.no_maps}</p>
          ) : editingMap !== null ? (
            <div>
              <h3 style={{ marginBottom: '.5rem' }}>{t.rspamd.edit_map} — ID {editingMap}</h3>
              <textarea
                value={mapContent}
                onChange={(e) => setMapContent(e.target.value)}
                rows={16}
                style={{ width: '100%', fontFamily: 'monospace', fontSize: '.82rem', resize: 'vertical', marginBottom: '.5rem' }}
              />
              <div style={{ display: 'flex', gap: '.5rem' }}>
                <button onClick={handleSaveMap} disabled={mapSaving}>{mapSaving ? t.common.saving : t.rspamd.save_map}</button>
                <button onClick={() => setEditingMap(null)}>{t.common.cancel}</button>
              </div>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>ID</th>
                  <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.rspamd.map_name}</th>
                  <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.rspamd.map_desc}</th>
                  <th style={{ textAlign: 'center', padding: '.35rem .5rem' }}>{t.common.actions}</th>
                </tr>
              </thead>
              <tbody>
                {maps.map((m) => (
                  <tr key={m.map} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '.35rem .5rem', fontFamily: 'monospace', fontSize: '.85rem' }}>{m.map}</td>
                    <td style={{ padding: '.35rem .5rem', fontFamily: 'monospace', fontSize: '.85rem', maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      title={m.uri}>{m.uri}</td>
                    <td style={{ padding: '.35rem .5rem', fontSize: '.85rem', opacity: .75 }}>{m.description || '—'}</td>
                    <td style={{ padding: '.35rem .5rem', textAlign: 'center' }}>
                      {m.editable && (
                        <button onClick={() => handleEditMap(m.map)} style={{ fontSize: '.82rem' }}>{t.rspamd.edit_map}</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {learnStatus && tab === 'maps' && <p style={{ marginTop: '.5rem', opacity: .85 }}>{learnStatus}</p>}
        </>
      )}
    </div>
  );
}
