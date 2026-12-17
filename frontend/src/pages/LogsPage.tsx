import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { useTranslation } from '../i18n';
import { useRefreshListener } from '../hooks/useRefreshListener';
import { IconDownload, IconCopy, IconWrapText, IconMaximize, IconMinimize, IconClock } from '../components/Icons';

type LogLevel = 'error' | 'warn' | 'info' | 'debug' | 'none';

function detectLevel(line: string): LogLevel {
  const l = line.toLowerCase();
  if (/\b(error|fatal|critical|panic|emerg)\b/.test(l)) return 'error';
  if (/\b(warn|warning)\b/.test(l)) return 'warn';
  if (/\b(info|notice)\b/.test(l)) return 'info';
  if (/\b(debug|trace)\b/.test(l)) return 'debug';
  return 'none';
}

const LEVEL_COLORS: Record<LogLevel, string> = {
  error: 'var(--color-danger)',
  warn: 'var(--color-warn)',
  info: 'var(--accent)',
  debug: 'var(--text-muted)',
  none: 'transparent',
};

function highlightSearch(line: string, search: string): (string | React.JSX.Element)[] {
  if (!search) return [line];
  const parts: (string | React.JSX.Element)[] = [];
  const lower = line.toLowerCase();
  const needle = search.toLowerCase();
  let idx = 0;
  let pos = lower.indexOf(needle, idx);
  while (pos !== -1) {
    if (pos > idx) parts.push(line.slice(idx, pos));
    parts.push(<mark key={pos}>{line.slice(pos, pos + needle.length)}</mark>);
    idx = pos + needle.length;
    pos = lower.indexOf(needle, idx);
  }
  if (idx < line.length) parts.push(line.slice(idx));
  return parts;
}

export function LogsPage() {
  const [type, setType] = useState('mailserver');
  const [lines, setLines] = useState(200);
  const [search, setSearch] = useState('');
  const [logs, setLogs] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [liveSearch, setLiveSearch] = useState('');
  const [wordWrap, setWordWrap] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const preRef = useRef<HTMLPreElement>(null);
  const { t } = useTranslation();

  const load = useCallback((logType: string, logLines: number, logSearch: string) => {
    setLoading(true);
    const params: Record<string, string | number> = { lines: logLines };
    if (logSearch) params.search = logSearch;
    api
      .get(`/logs/${logType}`, { params })
      .then((r) => setLogs(r.data.lines ?? []))
      .catch(() => setLogs([]))
      .finally(() => setLoading(false));
  }, []);

  const loadCurrent = useCallback(() => load(type, lines, search), [load, type, lines, search]);

  useEffect(() => { load(type, lines, search); }, [type]); // eslint-disable-line react-hooks/exhaustive-deps

  useRefreshListener(loadCurrent);

  useEffect(() => {
    if (autoRefresh <= 0) return;
    const id = setInterval(() => loadCurrent(), autoRefresh * 1000);
    return () => clearInterval(id);
  }, [autoRefresh, loadCurrent]);

  useEffect(() => {
    if (autoScroll && preRef.current) {
      preRef.current.scrollTop = preRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const scrollTo = (pos: 'top' | 'bottom') => {
    if (!preRef.current) return;
    preRef.current.scrollTop = pos === 'top' ? 0 : preRef.current.scrollHeight;
  };

  const filteredLogs = liveSearch
    ? logs.filter((l) => l.toLowerCase().includes(liveSearch.toLowerCase()))
    : logs;

  const handleDownload = () => {
    const blob = new Blob([filteredLogs.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${type}-logs-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(filteredLogs.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard not available */ }
  };

  useEffect(() => {
    if (!fullscreen) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setFullscreen(false); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [fullscreen]);

  return (
    <section
      className={fullscreen ? 'logs-fullscreen' : undefined}
      style={fullscreen ? { position: 'fixed', inset: 0, zIndex: 200, background: 'var(--bg)', padding: 16, display: 'flex', flexDirection: 'column', overflow: 'hidden' } : undefined}
    >
      <h2>{t.logs.title}</h2>

      {/* Controls */}
      <div className="card" style={{ marginBottom: 12, padding: '12px 16px', flexShrink: 0 }}>
        <div className="form-row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="mailserver">{t.logs.mailserver}</option>
            <option value="fail2ban">{t.logs.fail2ban}</option>
            <option value="rspamd">{t.logs.rspamd}</option>
            <option value="clamav">{t.logs.clamav}</option>
            <option value="freshclam">{t.logs.freshclam}</option>
            <option value="imapsync">{t.logs.imapsync}</option>
            <option value="webui">{t.logs.webui}</option>
          </select>
          <select value={lines} onChange={(e) => { setLines(Number(e.target.value)); }}>
            {[100, 200, 500, 1000, 2000].map((n) => (
              <option key={n} value={n}>{t.logs.lines_fmt(n)}</option>
            ))}
          </select>
          <input
            placeholder={t.logs.search_ph}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') load(type, lines, search); }}
            style={{ flex: '1 1 180px', minWidth: 120 }}
          />
          <button className="btn-primary" onClick={() => load(type, lines, search)}>
            {t.logs.refresh}
          </button>
        </div>

        {/* Second row: live filter + controls */}
        <div className="form-row" style={{ flexWrap: 'wrap', gap: 8, marginTop: 8, alignItems: 'center' }}>
          <input
            placeholder={t.logs.filter_ph}
            value={liveSearch}
            onChange={(e) => setLiveSearch(e.target.value)}
            style={{ flex: '1 1 180px', minWidth: 120 }}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, cursor: 'pointer', userSelect: 'none' }}>
            <input
              type="checkbox"
              checked={autoScroll}
              onChange={(e) => setAutoScroll(e.target.checked)}
            />
            {t.logs.auto_scroll}
          </label>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
            <IconClock size={14} />
            <select
              value={autoRefresh}
              onChange={(e) => setAutoRefresh(Number(e.target.value))}
              style={{ fontSize: 12, padding: '2px 4px' }}
            >
              <option value={0}>{t.logs.auto_refresh_off}</option>
              {[5, 10, 30, 60].map((n) => (
                <option key={n} value={n}>{t.logs.sec_fmt(n)}</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', gap: 4 }}>
            <button className="btn-sm" onClick={() => scrollTo('top')} title={t.logs.scroll_top}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="18 15 12 9 6 15"/></svg>
            </button>
            <button className="btn-sm" onClick={() => scrollTo('bottom')} title={t.logs.scroll_bottom}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="6 9 12 15 18 9"/></svg>
            </button>
            <button className="btn-sm" onClick={() => setWordWrap((w) => !w)} title={t.logs.word_wrap} style={wordWrap ? { background: 'var(--accent)', color: '#fff' } : undefined}>
              <IconWrapText size={14} />
            </button>
            <button className="btn-sm" onClick={handleCopy} title={copied ? t.logs.copied : t.logs.copy} style={copied ? { background: 'var(--color-ok)', color: '#fff' } : undefined}>
              <IconCopy size={14} />
            </button>
            <button className="btn-sm" onClick={handleDownload} title={t.logs.download}>
              <IconDownload size={14} />
            </button>
            <button className="btn-sm" onClick={() => setFullscreen((f) => !f)} title={fullscreen ? t.logs.exit_fullscreen : t.logs.fullscreen}>
              {fullscreen ? <IconMinimize size={14} /> : <IconMaximize size={14} />}
            </button>
          </div>

          {logs.length > 0 && (
            <span style={{ fontSize: 12, opacity: 0.6 }}>
              {liveSearch
                ? `${filteredLogs.length} / ${logs.length} ${t.logs.lines_label}`
                : `${logs.length} ${t.logs.lines_label}`}
            </span>
          )}
        </div>
      </div>

      {/* Log viewer */}
      {loading ? (
        <p>{t.logs.loading}</p>
      ) : filteredLogs.length === 0 ? (
        <p className="muted">{t.logs.no_logs}</p>
      ) : (
        <pre
          ref={preRef}
          className="log-viewer"
          style={{
            maxHeight: fullscreen ? undefined : '70vh',
            flex: fullscreen ? 1 : undefined,
            overflowY: 'auto',
            overflowX: wordWrap ? 'hidden' : 'auto',
            fontSize: '.78rem',
            lineHeight: 1.5,
            padding: '12px 16px',
            background: 'var(--card-bg, var(--surface))',
            border: '1px solid var(--border)',
            borderRadius: 8,
            margin: 0,
          }}
        >
          {filteredLogs.map((line, i) => {
            const level = detectLevel(line);
            return (
              <div key={i} style={{ display: 'flex', gap: 8 }}>
                <span style={{ width: 3, flexShrink: 0, borderRadius: 2, background: LEVEL_COLORS[level] }} />
                <span style={{ color: 'var(--text-muted)', userSelect: 'none', minWidth: 36, textAlign: 'right', flexShrink: 0, fontSize: '.72rem' }}>
                  {i + 1}
                </span>
                <span style={{ whiteSpace: wordWrap ? 'pre-wrap' : 'pre', wordBreak: wordWrap ? 'break-all' : undefined }}>
                  {highlightSearch(line, liveSearch || search)}
                </span>
              </div>
            );
          })}
        </pre>
      )}
    </section>
  );
}
