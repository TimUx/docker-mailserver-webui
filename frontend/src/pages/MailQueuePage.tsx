import { useCallback, useEffect, useState } from 'react';
import { api, csrfHeaders, extractDetail } from '../api/client';
import { useToast } from '../components/Toast';
import { useAuth } from '../contexts/auth';
import { useTranslation } from '../i18n';
import { useRefreshListener } from '../hooks/useRefreshListener';

type QueueEntry = {
  queue_id: string;
  size: number;
  date: string;
  sender: string;
  recipients: string[];
  active: boolean;
  hold: boolean;
  reason: string;
};

function formatSize(bytes: number): string {
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export function MailQueuePage() {
  const [entries, setEntries] = useState<QueueEntry[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [acting, setActing] = useState<string | null>(null);
  const csrf = useAuth((s) => s.csrfToken);
  const toast = useToast((s) => s.add);
  const { t } = useTranslation();

  const load = useCallback(() => {
    setError('');
    api.get('/queue/status')
      .then((r) => { setEntries(r.data.entries); setCount(r.data.count); })
      .catch(() => setError(t.mail_queue.failed_load))
      .finally(() => setLoading(false));
  }, [t]);

  useEffect(() => { load(); }, [load]);
  useRefreshListener(load);

  const act = async (action: () => Promise<any>, successMsg: string) => {
    try {
      await action();
      toast(successMsg);
      load();
    } catch (e: any) {
      toast(extractDetail(e, t.mail_queue.failed_action));
    } finally {
      setActing(null);
    }
  };

  const handleFlush = async () => {
    if (!confirm(t.mail_queue.flush_confirm)) return;
    setActing('flush');
    await act(() => api.post('/queue/flush', {}, { headers: csrfHeaders(csrf) }), t.mail_queue.flushed);
  };

  const handleDeleteAll = async () => {
    if (!confirm(t.mail_queue.delete_all_confirm)) return;
    setActing('delete-all');
    await act(() => api.post('/queue/delete-all', {}, { headers: csrfHeaders(csrf) }), t.mail_queue.deleted);
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t.mail_queue.delete_confirm(id))) return;
    setActing(id);
    await act(() => api.post(`/queue/${id}/delete`, {}, { headers: csrfHeaders(csrf) }), t.mail_queue.deleted);
  };

  const handleHold = async (id: string) => {
    setActing(id);
    await act(() => api.post(`/queue/${id}/hold`, {}, { headers: csrfHeaders(csrf) }), t.mail_queue.held);
  };

  const handleRelease = async (id: string) => {
    setActing(id);
    await act(() => api.post(`/queue/${id}/release`, {}, { headers: csrfHeaders(csrf) }), t.mail_queue.released);
  };

  const statusLabel = (entry: QueueEntry) => {
    if (entry.hold) return t.mail_queue.status_hold;
    if (entry.active) return t.mail_queue.status_active;
    return t.mail_queue.status_deferred;
  };

  const statusColor = (entry: QueueEntry) => {
    if (entry.hold) return '#f59e0b';
    if (entry.active) return '#22c55e';
    return '#94a3b8';
  };

  return (
    <div className="panel">
      <h1>{t.mail_queue.title}</h1>
      <p>{t.mail_queue.desc}</p>

      {loading && <p>{t.common.loading}</p>}
      {error && <p style={{ color: 'var(--color-warn, #f59e0b)' }}>{error}</p>}

      {!loading && count === 0 && !error && (
        <p style={{ opacity: .5 }}>{t.mail_queue.empty}</p>
      )}

      {count > 0 && (
        <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center', marginBottom: '.75rem', flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 600 }}>{t.mail_queue.messages(count)}</span>
          <button onClick={handleFlush} disabled={acting === 'flush'}>
            {t.mail_queue.flush}
          </button>
          <button onClick={handleDeleteAll} disabled={acting === 'delete-all'} style={{ color: '#ef4444' }}>
            {t.mail_queue.delete_all}
          </button>
        </div>
      )}

      {entries.length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)' }}>
                <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.mail_queue.queue_id}</th>
                <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.common.status}</th>
                <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.mail_queue.size}</th>
                <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.mail_queue.date}</th>
                <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.mail_queue.sender}</th>
                <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.mail_queue.recipients}</th>
                <th style={{ textAlign: 'left', padding: '.35rem .5rem' }}>{t.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.queue_id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '.35rem .5rem', fontFamily: 'monospace', fontSize: '.85rem' }}>
                    {entry.queue_id}
                  </td>
                  <td style={{ padding: '.35rem .5rem' }}>
                    <span style={{
                      fontSize: '.8rem',
                      padding: '.1rem .4rem',
                      borderRadius: '.3rem',
                      background: `${statusColor(entry)}20`,
                      color: statusColor(entry),
                    }}>
                      {statusLabel(entry)}
                    </span>
                  </td>
                  <td style={{ padding: '.35rem .5rem', fontFamily: 'monospace', fontSize: '.85rem' }}>
                    {formatSize(entry.size)}
                  </td>
                  <td style={{ padding: '.35rem .5rem', fontSize: '.85rem', opacity: .75 }}>
                    {entry.date}
                  </td>
                  <td style={{ padding: '.35rem .5rem', fontFamily: 'monospace', fontSize: '.85rem' }}>
                    {entry.sender}
                  </td>
                  <td style={{ padding: '.35rem .5rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '.15rem' }}>
                      {entry.recipients.map((r, i) => (
                        <code key={i} style={{ fontSize: '.8rem', wordBreak: 'break-all' }}>{r}</code>
                      ))}
                      {entry.reason && (
                        <span style={{ fontSize: '.75rem', opacity: .6, fontStyle: 'italic' }}>
                          {entry.reason}
                        </span>
                      )}
                    </div>
                  </td>
                  <td style={{ padding: '.35rem .5rem' }}>
                    <div style={{ display: 'flex', gap: '.3rem', flexWrap: 'wrap' }}>
                      {entry.hold ? (
                        <button
                          onClick={() => handleRelease(entry.queue_id)}
                          disabled={acting === entry.queue_id}
                          style={{ fontSize: '.8rem', color: '#22c55e' }}
                        >
                          ▶ {t.mail_queue.release}
                        </button>
                      ) : (
                        <button
                          onClick={() => handleHold(entry.queue_id)}
                          disabled={acting === entry.queue_id}
                          style={{ fontSize: '.8rem', color: '#f59e0b' }}
                        >
                          ⏸ {t.mail_queue.hold}
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(entry.queue_id)}
                        disabled={acting === entry.queue_id}
                        style={{ fontSize: '.8rem', color: '#ef4444' }}
                      >
                        🗑 {t.mail_queue.delete_msg}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
