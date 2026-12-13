import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { IconCopy } from '../components/Icons';
import { useTranslation } from '../i18n';

type Domain = { domain: string; description: string; managed: boolean };

const MODES = ['testing', 'enforce', 'none'] as const;
const MAX_AGES = [
  { value: '604800', label_key: 'max_age_1w' as const },
  { value: '2592000', label_key: 'max_age_1m' as const },
  { value: '31557600', label_key: 'max_age_1y' as const },
];

export function MtaStsPage() {
  const { t } = useTranslation();
  const [domains, setDomains] = useState<Domain[]>([]);
  const [domain, setDomain] = useState('');
  const [mxHost, setMxHost] = useState('');
  const [mode, setMode] = useState<typeof MODES[number]>('testing');
  const [maxAge, setMaxAge] = useState('604800');
  const [reportEmail, setReportEmail] = useState('');
  const [generated, setGenerated] = useState(false);
  const [copiedField, setCopiedField] = useState('');

  useEffect(() => {
    api.get('/dms/domains').then((r) => setDomains(r.data.domains)).catch(() => undefined);
  }, []);

  const effectiveMx = mxHost || (domain ? `mail.${domain}` : '');
  const effectiveReport = reportEmail || (domain ? `tls-reports@${domain}` : '');

  const generate = useCallback(() => {
    if (domain.trim()) setGenerated(true);
  }, [domain]);

  const copy = (text: string, field: string) => {
    navigator.clipboard.writeText(text).catch(() => undefined);
    setCopiedField(field);
    setTimeout(() => setCopiedField(''), 2000);
  };

  const CopyBtn = ({ text, field }: { text: string; field: string }) => (
    <button
      onClick={() => copy(text, field)}
      style={{ flexShrink: 0 }}
      title={t.mta_sts.copy}
    >
      {copiedField === field ? t.mta_sts.copied : <IconCopy size={14} />}
    </button>
  );

  const policyContent = `version: STSv1\nmode: ${mode}\nmx: ${effectiveMx}\nmax_age: ${maxAge}`;
  const policyUrl = `https://mta-sts.${domain}/.well-known/mta-sts.txt`;
  const dnsRecord = `v=STSv1; id=${new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 12)};`;
  const tlsRptRecord = `v=TLSRPTv1; rua=mailto:${effectiveReport}`;

  const dockerSnippet = `  mta-sts:
    image: nginx:alpine
    volumes:
      - ./mta-sts.txt:/usr/share/nginx/html/.well-known/mta-sts.txt:ro
    # Expose port 80; your reverse proxy handles HTTPS for mta-sts.${domain || 'yourdomain.com'}`;

  return (
    <div className="panel">
      <h1>{t.mta_sts.title}</h1>
      <p>{t.mta_sts.desc}</p>

      {domains.length > 0 && (
        <div className="domain-tabs" style={{ marginBottom: '.75rem' }}>
          {domains.map((d) => (
            <button
              key={d.domain}
              className={`domain-tab${domain === d.domain ? ' active' : ''}`}
              onClick={() => { setDomain(d.domain); setMxHost(''); setReportEmail(''); setGenerated(false); }}
            >
              {d.domain}
            </button>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem', marginBottom: '.75rem' }}>
        <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
          <input
            placeholder={t.mta_sts.domain_ph}
            value={domain}
            onChange={(e) => { setDomain(e.target.value); setGenerated(false); }}
            style={{ flex: 2, minWidth: '180px' }}
          />
          <input
            placeholder={t.mta_sts.mx_host_ph}
            value={mxHost}
            onChange={(e) => setMxHost(e.target.value)}
            style={{ flex: 2, minWidth: '180px' }}
          />
        </div>
        <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
          <select value={mode} onChange={(e) => setMode(e.target.value as typeof MODES[number])} style={{ flex: 2, minWidth: '180px' }}>
            {MODES.map((m) => (
              <option key={m} value={m}>{t.mta_sts[`mode_${m}`]}</option>
            ))}
          </select>
          <select value={maxAge} onChange={(e) => setMaxAge(e.target.value)} style={{ flex: 1, minWidth: '140px' }}>
            {MAX_AGES.map((a) => (
              <option key={a.value} value={a.value}>{t.mta_sts[a.label_key]}</option>
            ))}
          </select>
        </div>
        <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
          <input
            placeholder={t.mta_sts.report_email_ph}
            value={reportEmail}
            onChange={(e) => setReportEmail(e.target.value)}
            style={{ flex: 2, minWidth: '180px' }}
          />
          <button onClick={generate} disabled={!domain.trim()}>
            {t.mta_sts.generate}
          </button>
        </div>
      </div>

      {generated && domain && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>

          {/* DNS TXT Record */}
          <div className="panel" style={{ padding: '.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '.5rem' }}>
              <h3 style={{ margin: 0 }}>{t.mta_sts.dns_records}</h3>
            </div>
            <div style={{ display: 'flex', gap: '.5rem', alignItems: 'flex-start' }}>
              <span style={{ background: '#f59e0b', color: '#fff', borderRadius: '.3rem', padding: '.15rem .45rem', fontWeight: 700, fontSize: '.8rem', flexShrink: 0 }}>TXT</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: 'monospace', fontSize: '.85rem', wordBreak: 'break-all' }}>
                  <span style={{ opacity: .6 }}>Name: </span>_mta-sts.{domain}
                </div>
                <div style={{ fontFamily: 'monospace', fontSize: '.85rem', wordBreak: 'break-all' }}>
                  <span style={{ opacity: .6 }}>Value: </span>{dnsRecord}
                </div>
              </div>
              <CopyBtn text={dnsRecord} field="dns" />
            </div>
          </div>

          {/* Policy file */}
          <div className="panel" style={{ padding: '.75rem' }}>
            <h3 style={{ margin: '0 0 .25rem' }}>{t.mta_sts.policy_file}</h3>
            <p style={{ fontSize: '.8rem', opacity: .7, margin: '0 0 .5rem' }}>
              {t.mta_sts.policy_file_url}: <code>{policyUrl}</code>
            </p>
            <div style={{ display: 'flex', gap: '.5rem', alignItems: 'flex-start' }}>
              <pre style={{ flex: 1, margin: 0, padding: '.5rem', background: 'var(--surface-2, #1a1a2e)', borderRadius: '.3rem', fontSize: '.85rem', overflowX: 'auto', whiteSpace: 'pre' }}>
                {policyContent}
              </pre>
              <CopyBtn text={policyContent} field="policy" />
            </div>
          </div>

          {/* TLS Report */}
          <div className="panel" style={{ padding: '.75rem' }}>
            <h3 style={{ margin: '0 0 .5rem' }}>{t.mta_sts.tls_report}</h3>
            <div style={{ display: 'flex', gap: '.5rem', alignItems: 'flex-start' }}>
              <span style={{ background: '#f59e0b', color: '#fff', borderRadius: '.3rem', padding: '.15rem .45rem', fontWeight: 700, fontSize: '.8rem', flexShrink: 0 }}>TXT</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: 'monospace', fontSize: '.85rem', wordBreak: 'break-all' }}>
                  <span style={{ opacity: .6 }}>Name: </span>_smtp._tls.{domain}
                </div>
                <div style={{ fontFamily: 'monospace', fontSize: '.85rem', wordBreak: 'break-all' }}>
                  <span style={{ opacity: .6 }}>Value: </span>{tlsRptRecord}
                </div>
              </div>
              <CopyBtn text={tlsRptRecord} field="tls" />
            </div>
          </div>

          {/* DMS env */}
          <div className="panel" style={{ padding: '.75rem' }}>
            <h3 style={{ margin: '0 0 .5rem' }}>{t.mta_sts.dms_env}</h3>
            <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center' }}>
              <code style={{ flex: 1, padding: '.4rem .6rem', background: 'var(--surface-2, #1a1a2e)', borderRadius: '.3rem', fontSize: '.85rem' }}>ENABLE_MTA_STS=1</code>
              <CopyBtn text="ENABLE_MTA_STS=1" field="env" />
            </div>
          </div>

          {/* Docker snippet */}
          <div className="panel" style={{ padding: '.75rem' }}>
            <h3 style={{ margin: '0 0 .25rem' }}>{t.mta_sts.docker_snippet}</h3>
            <p style={{ fontSize: '.8rem', opacity: .7, margin: '0 0 .5rem' }}>{t.mta_sts.docker_snippet_desc}</p>
            <div style={{ display: 'flex', gap: '.5rem', alignItems: 'flex-start' }}>
              <pre style={{ flex: 1, margin: 0, padding: '.5rem', background: 'var(--surface-2, #1a1a2e)', borderRadius: '.3rem', fontSize: '.85rem', overflowX: 'auto', whiteSpace: 'pre' }}>
                {dockerSnippet}
              </pre>
              <CopyBtn text={dockerSnippet} field="docker" />
            </div>
          </div>

          {/* Setup steps */}
          <div className="panel" style={{ padding: '.75rem', background: 'var(--surface-2)' }}>
            <strong>{t.mta_sts.setup_steps}</strong>
            <ol style={{ margin: '.5rem 0 0 1rem', lineHeight: 1.8 }}>
              <li>{t.mta_sts.step_dns_txt}</li>
              <li>{t.mta_sts.step_policy}</li>
              <li>{t.mta_sts.step_tls_report}</li>
              <li>{t.mta_sts.step_dms_env}</li>
              <li>{t.mta_sts.step_test}</li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
