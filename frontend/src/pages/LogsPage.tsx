import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { useTranslation } from '../i18n';
import { useRefreshListener } from '../hooks/useRefreshListener';

function highlightSearch(line: string, search: string): (string | JSX.Element)[] {
  if (!search) return [line];
  const parts: (string | JSX.Element)[] = [];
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

  return (
    <section>
      <h2>{t.logs.title}</h2>

      {/* Controls */}
      <div className="card" style={{ marginBottom: 12, padding: '12px 16px' }}>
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
          <button className="btn-sm" onClick={() => scrollTo('top')} title={t.logs.scroll_top}>⬆</button>
          <button className="btn-sm" onClick={() => scrollTo('bottom')} title={t.logs.scroll_bottom}>⬇</button>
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
            maxHeight: '70vh',
            overflowY: 'auto',
            overflowX: 'auto',
            fontSize: '.78rem',
            lineHeight: 1.5,
            padding: '12px 16px',
            background: 'var(--card-bg)',
            border: '1px solid var(--border)',
            borderRadius: 8,
            margin: 0,
          }}
        >
          {filteredLogs.map((line, i) => (
            <div key={i} style={{ display: 'flex', gap: 12 }}>
              <span style={{ color: 'var(--text-muted)', userSelect: 'none', minWidth: 36, textAlign: 'right', flexShrink: 0 }}>
                {i + 1}
              </span>
              <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
                {highlightSearch(line, liveSearch || search)}
              </span>
            </div>
          ))}
        </pre>
      )}
    </section>
  );
}
