import { useRef, useState } from 'react';
import { api, csrfHeaders, extractDetail } from '../api/client';
import { useToast } from '../components/Toast';
import { useAuth } from '../contexts/auth';
import { useTranslation } from '../i18n';

export function BackupPage() {
  const [downloading, setDownloading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [results, setResults] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const csrf = useAuth((s) => s.csrfToken);
  const toast = useToast((s) => s.add);
  const { t } = useTranslation();

  const download = async () => {
    setDownloading(true);
    setError('');
    try {
      const res = await api.get('/backup/download', { responseType: 'blob' });
      const disposition = res.headers['content-disposition'] ?? '';
      const match = disposition.match(/filename="?([^"]+)"?/);
      const filename = match?.[1] ?? 'dms-backup.tar.gz';
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      toast(t.backup.download_started);
    } catch (e: any) {
      setError(extractDetail(e, t.backup.failed_download));
    } finally {
      setDownloading(false);
    }
  };

  const restore = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    setRestoring(true);
    setError('');
    setResults(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await api.post('/backup/restore', form, {
        headers: { ...csrfHeaders(csrf), 'Content-Type': 'multipart/form-data' },
      });
      setResults(res.data.restored);
      toast(t.backup.restore_success);
    } catch (e: any) {
      setError(extractDetail(e, t.backup.failed_restore));
    } finally {
      setRestoring(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="panel">
      <h1>{t.backup.title}</h1>
      <p style={{ opacity: 0.7, marginBottom: '1.5rem' }}>{t.backup.desc}</p>

      {error && <p style={{ color: 'var(--color-warn, #f59e0b)', marginBottom: '1rem' }}>{error}</p>}

      <div className="panel" style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ fontSize: '1.1rem', marginBottom: '.75rem' }}>{t.backup.download_title}</h2>
        <p style={{ opacity: 0.7, fontSize: '.9rem', marginBottom: '.75rem' }}>{t.backup.download_desc}</p>
        <button onClick={download} disabled={downloading}>
          {downloading ? t.common.loading : t.backup.download_btn}
        </button>
      </div>

      <div className="panel">
        <h2 style={{ fontSize: '1.1rem', marginBottom: '.75rem' }}>{t.backup.restore_title}</h2>
        <p style={{ opacity: 0.7, fontSize: '.9rem', marginBottom: '.75rem' }}>{t.backup.restore_desc}</p>
        <div className="row" style={{ gap: '.5rem' }}>
          <input ref={fileRef} type="file" accept=".tar.gz,.tgz" />
          <button onClick={restore} disabled={restoring}>
            {restoring ? t.common.loading : t.backup.restore_btn}
          </button>
        </div>
      </div>

      {results && (
        <div className="panel" style={{ marginTop: '1rem' }}>
          <h3 style={{ fontSize: '1rem', marginBottom: '.5rem' }}>{t.backup.results}</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)' }}>
                <th style={{ textAlign: 'left', padding: '.4rem .5rem' }}>{t.backup.file_col}</th>
                <th style={{ textAlign: 'left', padding: '.4rem .5rem' }}>{t.common.status}</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(results).map(([file, status]) => (
                <tr key={file} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '.4rem .5rem', fontFamily: 'monospace', fontSize: '.85rem' }}>{file}</td>
                  <td style={{ padding: '.4rem .5rem' }}>
                    <span style={{
                      padding: '.15rem .5rem',
                      borderRadius: '.25rem',
                      fontSize: '.8rem',
                      fontWeight: 600,
                      background: status === 'restored' ? 'rgba(34,197,94,.15)' : 'rgba(239,68,68,.15)',
                      color: status === 'restored' ? '#22c55e' : '#ef4444',
                    }}>{status}</span>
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
