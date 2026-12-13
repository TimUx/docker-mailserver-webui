import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { IconCopy } from '../components/Icons';
import { useTranslation } from '../i18n';

type Domain = { domain: string; description: string; managed: boolean };

export function AutodiscoverPage() {
  const { t } = useTranslation();
  const [domains, setDomains] = useState<Domain[]>([]);
  const [domain, setDomain] = useState('');
  const [company, setCompany] = useState('');
  const [imapHost, setImapHost] = useState('');
  const [imapPort, setImapPort] = useState('993');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [generated, setGenerated] = useState(false);
  const [copiedField, setCopiedField] = useState('');

  useEffect(() => {
    api.get('/dms/domains').then((r) => setDomains(r.data.domains)).catch(() => undefined);
  }, []);

  const effectiveImap = imapHost || (domain ? `mail.${domain}` : '');
  const effectiveSmtp = smtpHost || (domain ? `mail.${domain}` : '');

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
      title={t.autodiscover.copy}
    >
      {copiedField === field ? t.autodiscover.copied : <IconCopy size={14} />}
    </button>
  );

  const dnsRecords = [
    { type: 'A', name: `autoconfig.${domain}`, value: '<YOUR_SERVER_IP>' },
    { type: 'A', name: `autodiscover.${domain}`, value: '<YOUR_SERVER_IP>' },
    { type: 'SRV', name: `_autodiscover._tcp.${domain}`, value: `0 0 443 autodiscover.${domain}` },
    { type: 'SRV', name: `_imaps._tcp.${domain}`, value: `0 0 ${imapPort} ${effectiveImap}` },
    { type: 'SRV', name: `_submission._tcp.${domain}`, value: `0 0 ${smtpPort} ${effectiveSmtp}` },
    { type: 'TXT', name: `@`, value: `mailconf=https://autoconfig.${domain}/mail/config-v1.1.xml` },
  ];

  const dockerCompose = `  autodiscover:
    image: monogramm/autodiscover-email-settings:latest
    container_name: autodiscover
    environment:
      - COMPANY_NAME=${company || domain}
      - SUPPORT_URL=https://autodiscover.${domain}
      - DOMAIN=${domain}
      - IMAP_HOST=${effectiveImap}
      - IMAP_PORT=${imapPort}
      - IMAP_SOCKET=SSL
      - SMTP_HOST=${effectiveSmtp}
      - SMTP_PORT=${smtpPort}
      - SMTP_SOCKET=STARTTLS
    restart: unless-stopped`;

  const proxySnippet = `# Nginx reverse proxy for autodiscover
server {
    listen 443 ssl;
    server_name autoconfig.${domain} autodiscover.${domain};

    ssl_certificate     /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    location / {
        proxy_pass http://autodiscover:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}`;

  const TYPE_COLORS: Record<string, string> = {
    A: '#22c55e',
    SRV: '#3b82f6',
    TXT: '#f59e0b',
  };

  return (
    <div className="panel">
      <h1>{t.autodiscover.title}</h1>
      <p>{t.autodiscover.desc}</p>

      {domains.length > 0 && (
        <div className="domain-tabs" style={{ marginBottom: '.75rem' }}>
          {domains.map((d) => (
            <button
              key={d.domain}
              className={`domain-tab${domain === d.domain ? ' active' : ''}`}
              onClick={() => { setDomain(d.domain); setImapHost(''); setSmtpHost(''); setCompany(''); setGenerated(false); }}
            >
              {d.domain}
            </button>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem', marginBottom: '.75rem' }}>
        <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
          <input
            placeholder={t.autodiscover.domain_ph}
            value={domain}
            onChange={(e) => { setDomain(e.target.value); setGenerated(false); }}
            style={{ flex: 2, minWidth: '180px' }}
          />
          <input
            placeholder={t.autodiscover.company_ph}
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            style={{ flex: 2, minWidth: '180px' }}
          />
        </div>
        <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
          <input
            placeholder={`${t.autodiscover.imap_host} (mail.${domain || '...'})`}
            value={imapHost}
            onChange={(e) => setImapHost(e.target.value)}
            style={{ flex: 2, minWidth: '140px' }}
          />
          <input
            placeholder={t.autodiscover.imap_port}
            value={imapPort}
            onChange={(e) => setImapPort(e.target.value)}
            style={{ flex: 1, minWidth: '80px', maxWidth: '100px' }}
          />
          <input
            placeholder={`${t.autodiscover.smtp_host} (mail.${domain || '...'})`}
            value={smtpHost}
            onChange={(e) => setSmtpHost(e.target.value)}
            style={{ flex: 2, minWidth: '140px' }}
          />
          <input
            placeholder={t.autodiscover.smtp_port}
            value={smtpPort}
            onChange={(e) => setSmtpPort(e.target.value)}
            style={{ flex: 1, minWidth: '80px', maxWidth: '100px' }}
          />
        </div>
        <div>
          <button onClick={generate} disabled={!domain.trim()}>
            {t.autodiscover.generate}
          </button>
        </div>
      </div>

      {generated && domain && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>

          {/* Supported clients */}
          <div className="panel" style={{ padding: '.75rem' }}>
            <h3 style={{ margin: '0 0 .5rem' }}>{t.autodiscover.supported_clients}</h3>
            <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
              {[t.autodiscover.thunderbird, t.autodiscover.outlook, t.autodiscover.apple_mail, t.autodiscover.ios].map((client) => (
                <span key={client} style={{ background: 'var(--surface-2, #1a1a2e)', borderRadius: '.3rem', padding: '.25rem .6rem', fontSize: '.85rem' }}>{client}</span>
              ))}
            </div>
          </div>

          {/* DNS Records */}
          <div className="panel" style={{ padding: '.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '.5rem' }}>
              <h3 style={{ margin: 0 }}>{t.autodiscover.dns_records}</h3>
              <button onClick={() => copy(dnsRecords.map((r) => `${r.name}\tIN\t${r.type}\t${r.value}`).join('\n'), 'dns-all')}>
                {copiedField === 'dns-all' ? t.autodiscover.copied : t.autodiscover.copy}
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem' }}>
              {dnsRecords.map((rec, i) => (
                <div key={i} style={{ display: 'flex', gap: '.5rem', alignItems: 'flex-start' }}>
                  <span style={{
                    background: TYPE_COLORS[rec.type] ?? '#64748b',
                    color: '#fff', borderRadius: '.3rem', padding: '.15rem .45rem',
                    fontWeight: 700, fontSize: '.8rem', flexShrink: 0, minWidth: '36px', textAlign: 'center',
                  }}>{rec.type}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: 'monospace', fontSize: '.85rem', wordBreak: 'break-all' }}>
                      <span style={{ opacity: .6 }}>Name: </span>{rec.name}
                    </div>
                    <div style={{ fontFamily: 'monospace', fontSize: '.85rem', wordBreak: 'break-all' }}>
                      <span style={{ opacity: .6 }}>Value: </span>{rec.value}
                    </div>
                  </div>
                  <CopyBtn text={rec.value} field={`dns-${i}`} />
                </div>
              ))}
            </div>
          </div>

          {/* Docker Compose */}
          <div className="panel" style={{ padding: '.75rem' }}>
            <h3 style={{ margin: '0 0 .5rem' }}>{t.autodiscover.docker_compose}</h3>
            <div style={{ display: 'flex', gap: '.5rem', alignItems: 'flex-start' }}>
              <pre style={{ flex: 1, margin: 0, padding: '.5rem', background: 'var(--surface-2, #1a1a2e)', borderRadius: '.3rem', fontSize: '.85rem', overflowX: 'auto', whiteSpace: 'pre' }}>
                {dockerCompose}
              </pre>
              <CopyBtn text={dockerCompose} field="compose" />
            </div>
          </div>

          {/* Reverse Proxy */}
          <div className="panel" style={{ padding: '.75rem' }}>
            <h3 style={{ margin: '0 0 .5rem' }}>{t.autodiscover.reverse_proxy}</h3>
            <div style={{ display: 'flex', gap: '.5rem', alignItems: 'flex-start' }}>
              <pre style={{ flex: 1, margin: 0, padding: '.5rem', background: 'var(--surface-2, #1a1a2e)', borderRadius: '.3rem', fontSize: '.85rem', overflowX: 'auto', whiteSpace: 'pre' }}>
                {proxySnippet}
              </pre>
              <CopyBtn text={proxySnippet} field="proxy" />
            </div>
          </div>

          {/* Setup steps */}
          <div className="panel" style={{ padding: '.75rem', background: 'var(--surface-2)' }}>
            <strong>{t.autodiscover.setup_steps}</strong>
            <ol style={{ margin: '.5rem 0 0 1rem', lineHeight: 1.8 }}>
              <li>{t.autodiscover.step_container}</li>
              <li>{t.autodiscover.step_dns}</li>
              <li>{t.autodiscover.step_proxy}</li>
              <li>{t.autodiscover.step_test}</li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
