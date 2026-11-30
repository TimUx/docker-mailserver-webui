export const SERVICE_LABELS: Record<string, string> = {
  rspamd: 'Rspamd – Spam Filter',
  redis: 'Redis – Cache',
  clamav: 'ClamAV – Virus Scanner',
  mailserver: 'docker-mailserver',
};

/** Label of a service; Redis is shown as Valkey if that is what actually runs. */
export function serviceLabel(name: string, product?: string): string {
  if (name === 'redis' && product === 'Valkey') return 'Valkey – Cache';
  return SERVICE_LABELS[name] ?? name;
}

export function statusColor(status: string): string {
  if (status === 'running') return 'var(--color-ok, #22c55e)';
  if (status === 'unknown' || status === 'disabled') return 'var(--color-muted, #94a3b8)';
  return 'var(--color-warn, #f59e0b)';
}
