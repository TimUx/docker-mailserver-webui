type P = { size?: number; className?: string };

const s = (size = 18) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

export const IconDashboard = ({ size }: P) => <svg {...s(size)}><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>;
export const IconUsers = ({ size }: P) => <svg {...s(size)}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>;
export const IconGlobe = ({ size }: P) => <svg {...s(size)}><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>;
export const IconForward = ({ size }: P) => <svg {...s(size)}><polyline points="15 17 20 12 15 7"/><path d="M4 12h16"/></svg>;
export const IconKey = ({ size }: P) => <svg {...s(size)}><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78zM15.5 7.5l3 3L22 7l-3-3"/></svg>;
export const IconCompass = ({ size }: P) => <svg {...s(size)}><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88"/></svg>;
export const IconSmartphone = ({ size }: P) => <svg {...s(size)}><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>;
export const IconActivity = ({ size }: P) => <svg {...s(size)}><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>;
export const IconShield = ({ size }: P) => <svg {...s(size)}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>;
export const IconMail = ({ size }: P) => <svg {...s(size)}><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>;
export const IconSync = ({ size }: P) => <svg {...s(size)}><path d="M21.5 2v6h-6"/><path d="M2.5 22v-6h6"/><path d="M2 11.5a10 10 0 0 1 18.8-4.3"/><path d="M22 12.5a10 10 0 0 1-18.8 4.3"/></svg>;
export const IconArchive = ({ size }: P) => <svg {...s(size)}><path d="M21 8v13H3V8"/><path d="M1 3h22v5H1z"/><path d="M10 12h4"/></svg>;
export const IconFile = ({ size }: P) => <svg {...s(size)}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>;
export const IconSettings = ({ size }: P) => <svg {...s(size)}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>;
export const IconInbox = ({ size }: P) => <svg {...s(size)}><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>;
export const IconTag = ({ size }: P) => <svg {...s(size)}><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>;

// ── Service logos (filled, no stroke) ──

export const LogoMailserver = ({ size = 28 }: P) => (
  <svg width={size} height={size} viewBox="30 70 940 870" fill="none">
    <polygon points="351,238 411,379 182,912 55,912" fill="#A6D9EA" stroke="#235E7A" strokeWidth="2" strokeLinejoin="round"/>
    <polygon points="430,425 493,572 347,912 215,912" fill="#27A7CC" stroke="#0B4766" strokeWidth="2" strokeLinejoin="round"/>
    <polygon points="326,95 426,95 641,599 541,599" fill="#87C9DF" stroke="#235E7A" strokeWidth="2" strokeLinejoin="round"/>
    <polygon points="465,95 592,95 805,599 676,599" fill="#0073AB" stroke="#053854" strokeWidth="2" strokeLinejoin="round"/>
    <polygon points="508,634 945,634 892,756 455,756" fill="#1A9AC4" stroke="#063F5C" strokeWidth="2" strokeLinejoin="round"/>
    <polygon points="438,792 805,792 752,912 385,912" fill="#128DB9" stroke="#063F5C" strokeWidth="2" strokeLinejoin="round"/>
  </svg>
);

export const LogoRspamd = ({ size = 28 }: P) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
    {/* Orange arrow/mountain */}
    <path d="M24 4L38 22H10L24 4z" fill="#e8650a" stroke="#e8650a" strokeWidth="2" strokeLinejoin="round"/>
    <line x1="8" y1="10" x2="18" y2="10" stroke="#e8650a" strokeWidth="2.5" strokeLinecap="round"/>
    <line x1="10" y1="14" x2="17" y2="14" stroke="#e8650a" strokeWidth="2" strokeLinecap="round"/>
    <line x1="12" y1="18" x2="16" y2="18" stroke="#e8650a" strokeWidth="1.5" strokeLinecap="round"/>
    {/* Blue checkmark */}
    <path d="M14 32l6 7 14-15" stroke="#42a5f5" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

export const LogoValkey = ({ size = 28 }: P) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
    {/* Outer hexagon */}
    <path d="M24 2L44 14v20L24 46 4 34V14L24 2z" fill="#6c7ee1"/>
    {/* Inner hexagon cutout */}
    <path d="M24 10L37 18v12L24 38 11 30V18L24 10z" fill="#fff"/>
    {/* Inner hex fill */}
    <path d="M24 14L33 19.5v9L24 34 15 28.5v-9L24 14z" fill="#6c7ee1"/>
    {/* Keyhole */}
    <circle cx="24" cy="22" r="4.5" fill="#fff"/>
    <rect x="22" y="25" width="4" height="7" rx="1" fill="#fff"/>
    <circle cx="24" cy="22" r="2" fill="#6c7ee1"/>
  </svg>
);

export const LogoClamav = ({ size = 28 }: P) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
    {/* Red head */}
    <circle cx="24" cy="26" r="17" fill="#c62828"/>
    <circle cx="24" cy="26" r="17" fill="url(#clamGrad)"/>
    {/* Horns */}
    <path d="M12 14L10 4l6 8z" fill="#c62828"/>
    <path d="M36 14l2-10-6 8z" fill="#c62828"/>
    {/* Angry eyes */}
    <path d="M14 20l8 3" stroke="#1a1a1a" strokeWidth="2.5" strokeLinecap="round"/>
    <path d="M34 20l-8 3" stroke="#1a1a1a" strokeWidth="2.5" strokeLinecap="round"/>
    {/* Eye whites */}
    <ellipse cx="18" cy="26" rx="3.5" ry="3" fill="#fff"/>
    <ellipse cx="30" cy="26" rx="3.5" ry="3" fill="#fff"/>
    {/* Pupils */}
    <circle cx="19" cy="26" r="1.5" fill="#1a1a1a"/>
    <circle cx="31" cy="26" r="1.5" fill="#1a1a1a"/>
    <defs><radialGradient id="clamGrad" cx="0.4" cy="0.35"><stop offset="0%" stopColor="#ef5350"/><stop offset="100%" stopColor="#b71c1c"/></radialGradient></defs>
  </svg>
);

// Map service key → logo component
export const SERVICE_LOGOS: Record<string, (p: P) => JSX.Element> = {
  mailserver: LogoMailserver,
  rspamd: LogoRspamd,
  redis: LogoValkey,
  clamav: LogoClamav,
};
