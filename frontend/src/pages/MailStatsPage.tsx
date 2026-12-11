import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from '../i18n';
import { api } from '../api/client';

type DayStats = { date: string; sent: number; received: number; rejected: number; bounced: number };
type TopEntry = { name: string; count: number };
type Stats = {
  summary: {
    total_sent: number;
    total_received: number;
    total_rejected: number;
    total_bounced: number;
    total_deferred: number;
    total_size_bytes: number;
  };
  daily: DayStats[];
  top_senders: TopEntry[];
  top_recipients: TopEntry[];
  top_sender_domains: TopEntry[];
  top_recipient_domains: TopEntry[];
  error?: string;
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function BarChart({ data, keys, colors, labels }: {
  data: DayStats[];
  keys: (keyof DayStats)[];
  colors: string[];
  labels: string[];
}) {
  if (!data.length) return null;
  const maxVal = Math.max(1, ...data.flatMap(d => keys.map(k => d[k] as number)));
  const barW = Math.max(16, Math.min(48, 600 / data.length));
  const chartH = 200;
  const chartW = data.length * (barW * keys.length + 8) + 40;

  return (
    <div style={{ overflowX: 'auto' }}>
      <svg width={Math.max(chartW, 300)} height={chartH + 60} style={{ display: 'block' }}>
        {/* Y-axis labels */}
        <text x="2" y="14" fill="var(--text-secondary)" fontSize="10">{maxVal}</text>
        <text x="2" y={chartH / 2 + 7} fill="var(--text-secondary)" fontSize="10">{Math.round(maxVal / 2)}</text>
        <text x="2" y={chartH + 2} fill="var(--text-secondary)" fontSize="10">0</text>
        {/* Grid lines */}
        <line x1="30" y1="10" x2={chartW} y2="10" stroke="var(--border)" strokeDasharray="4 4" />
        <line x1="30" y1={chartH / 2 + 2} x2={chartW} y2={chartH / 2 + 2} stroke="var(--border)" strokeDasharray="4 4" />
        <line x1="30" y1={chartH} x2={chartW} y2={chartH} stroke="var(--border)" />

        {data.map((d, i) => {
          const groupX = 40 + i * (barW * keys.length + 8);
          return (
            <g key={d.date}>
              {keys.map((k, ki) => {
                const val = d[k] as number;
                const h = (val / maxVal) * (chartH - 14);
                return (
                  <g key={k}>
                    <rect
                      x={groupX + ki * barW}
                      y={chartH - h}
                      width={barW - 2}
                      height={h}
                      fill={colors[ki]}
                      rx="2"
                      opacity="0.85"
                    >
                      <title>{`${labels[ki]}: ${val}`}</title>
                    </rect>
                    {val > 0 && (
                      <text
                        x={groupX + ki * barW + (barW - 2) / 2}
                        y={chartH - h - 3}
                        textAnchor="middle"
                        fill="var(--text-secondary)"
                        fontSize="9"
                      >
                        {val}
                      </text>
                    )}
                  </g>
                );
              })}
              <text
                x={groupX + (barW * keys.length) / 2}
                y={chartH + 16}
                textAnchor="middle"
                fill="var(--text-secondary)"
                fontSize="10"
              >
                {d.date.slice(5)}
              </text>
            </g>
          );
        })}
      </svg>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 8, fontSize: 12 }}>
        {labels.map((l, i) => (
          <span key={l} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 2, background: colors[i] }} />
            {l}
          </span>
        ))}
      </div>
    </div>
  );
}

function TopTable({ data, label }: { data: TopEntry[]; label: string }) {
  if (!data.length) return null;
  const max = data[0]?.count || 1;
  return (
    <div className="card" style={{ flex: '1 1 300px', minWidth: 0 }}>
      <h3 style={{ margin: '0 0 12px' }}>{label}</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {data.map((e) => (
          <div key={e.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13 }} title={e.name}>
              {e.name || '(empty)'}
            </div>
            <div style={{ width: 100, background: 'var(--border)', borderRadius: 3, height: 14, flexShrink: 0 }}>
              <div style={{ width: `${(e.count / max) * 100}%`, background: 'var(--accent)', borderRadius: 3, height: '100%', minWidth: 2 }} />
            </div>
            <span style={{ fontSize: 12, minWidth: 32, textAlign: 'right' }}>{e.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MailStatsPage() {
  const { t } = useTranslation();
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    api.get('/mail-stats')
      .then((r) => {
        if (r.data.error) {
          setError(r.data.error);
        } else {
          setStats(r.data);
          setError('');
        }
      })
      .catch(() => setError(t.mail_stats.failed_load))
      .finally(() => setLoading(false));
  }, [t]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const h = () => load();
    window.addEventListener('dms-refresh', h);
    return () => window.removeEventListener('dms-refresh', h);
  }, [load]);

  if (loading) return <p>{t.common.loading}</p>;
  if (error) return <p className="error-text">{error}</p>;
  if (!stats) return null;

  const { summary } = stats;

  return (
    <section>
      <h2>{t.mail_stats.title}</h2>
      <p className="page-desc">{t.mail_stats.desc}</p>

      {/* Summary cards */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 24 }}>
        <div className="card stat-card">
          <div className="stat-value">{summary.total_received}</div>
          <div className="stat-label">{t.mail_stats.received}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-value">{summary.total_sent}</div>
          <div className="stat-label">{t.mail_stats.sent}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-value">{summary.total_rejected}</div>
          <div className="stat-label">{t.mail_stats.rejected}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-value">{summary.total_bounced}</div>
          <div className="stat-label">{t.mail_stats.bounced}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-value">{summary.total_deferred}</div>
          <div className="stat-label">{t.mail_stats.deferred}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-value">{formatBytes(summary.total_size_bytes)}</div>
          <div className="stat-label">{t.mail_stats.total_volume}</div>
        </div>
      </div>

      {/* Daily chart */}
      <div className="card" style={{ marginBottom: 24 }}>
        <h3 style={{ margin: '0 0 12px' }}>{t.mail_stats.daily_traffic}</h3>
        {stats.daily.length === 0 ? (
          <p>{t.mail_stats.no_data}</p>
        ) : (
          <BarChart
            data={stats.daily}
            keys={['received', 'sent', 'rejected', 'bounced']}
            colors={['#42a5f5', '#66bb6a', '#ef5350', '#ffa726']}
            labels={[t.mail_stats.received, t.mail_stats.sent, t.mail_stats.rejected, t.mail_stats.bounced]}
          />
        )}
      </div>

      {/* Top tables */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginBottom: 16 }}>
        <TopTable data={stats.top_senders} label={t.mail_stats.top_senders} />
        <TopTable data={stats.top_recipients} label={t.mail_stats.top_recipients} />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
        <TopTable data={stats.top_sender_domains} label={t.mail_stats.top_sender_domains} />
        <TopTable data={stats.top_recipient_domains} label={t.mail_stats.top_recipient_domains} />
      </div>
    </section>
  );
}
