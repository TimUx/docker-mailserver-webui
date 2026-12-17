import type React from 'react';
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
export const IconSlash = ({ size }: P) => <svg {...s(size)}><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>;
export const IconBarChart = ({ size }: P) => <svg {...s(size)}><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>;
export const IconUserCheck = ({ size }: P) => <svg {...s(size)}><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/></svg>;
export const IconRelay = ({ size }: P) => <svg {...s(size)}><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>;
export const IconRefresh = ({ size, className }: P) => <svg {...s(size)} className={className}><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>;
export const IconLogout = ({ size }: P) => <svg {...s(size)}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>;
export const IconMoon = ({ size }: P) => <svg {...s(size)}><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>;
export const IconSun = ({ size }: P) => <svg {...s(size)}><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>;
export const IconTrash = ({ size }: P) => <svg {...s(size)}><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>;
export const IconEye = ({ size }: P) => <svg {...s(size)}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>;
export const IconEyeOff = ({ size }: P) => <svg {...s(size)}><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>;
export const IconFilter = ({ size }: P) => <svg {...s(size)}><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>;
export const IconLock = ({ size }: P) => <svg {...s(size)}><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>;
export const IconZap = ({ size }: P) => <svg {...s(size)}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>;
export const IconEdit = ({ size }: P) => <svg {...s(size)}><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>;
export const IconCopy = ({ size }: P) => <svg {...s(size)}><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>;
export const IconDownload = ({ size }: P) => <svg {...s(size)}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>;
export const IconPlay = ({ size }: P) => <svg {...s(size)}><polygon points="5 3 19 12 5 21 5 3"/></svg>;
export const IconMaximize = ({ size }: P) => <svg {...s(size)}><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>;
export const IconMinimize = ({ size }: P) => <svg {...s(size)}><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>;
export const IconWrapText = ({ size }: P) => <svg {...s(size)}><line x1="3" y1="6" x2="21" y2="6"/><path d="M3 12h15a3 3 0 1 1 0 6h-4"/><polyline points="16 16 14 18 16 20"/><line x1="3" y1="18" x2="10" y2="18"/></svg>;
export const IconClock = ({ size }: P) => <svg {...s(size)}><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>;

// ── Country flags (inline SVG, no emoji dependency) ──
export const FlagEN = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={Math.round(size * 0.6)} viewBox="0 0 60 36" style={{ borderRadius: 2, verticalAlign: 'middle' }}>
    <rect width="60" height="36" fill="#012169"/>
    <path d="M0 0L60 36M60 0L0 36" stroke="#fff" strokeWidth="6"/>
    <path d="M0 0L60 36M60 0L0 36" stroke="#C8102E" strokeWidth="2"/>
    <path d="M30 0v36M0 18h60" stroke="#fff" strokeWidth="10"/>
    <path d="M30 0v36M0 18h60" stroke="#C8102E" strokeWidth="6"/>
  </svg>
);
export const FlagDE = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={Math.round(size * 0.6)} viewBox="0 0 60 36" style={{ borderRadius: 2, verticalAlign: 'middle' }}>
    <rect width="60" height="12" fill="#000"/>
    <rect y="12" width="60" height="12" fill="#DD0000"/>
    <rect y="24" width="60" height="12" fill="#FFCC00"/>
  </svg>
);
export const FlagES = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={Math.round(size * 0.6)} viewBox="0 0 60 36" style={{ borderRadius: 2, verticalAlign: 'middle' }}>
    <rect width="60" height="9" fill="#AA151B"/>
    <rect y="9" width="60" height="18" fill="#F1BF00"/>
    <rect y="27" width="60" height="9" fill="#AA151B"/>
  </svg>
);

export const FlagFR = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={Math.round(size * 0.6)} viewBox="0 0 60 36" style={{ borderRadius: 2, verticalAlign: 'middle' }}>
    <rect width="20" height="36" fill="#002395"/>
    <rect x="20" width="20" height="36" fill="#fff"/>
    <rect x="40" width="20" height="36" fill="#ED2939"/>
  </svg>
);
export const FlagIT = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={Math.round(size * 0.6)} viewBox="0 0 60 36" style={{ borderRadius: 2, verticalAlign: 'middle' }}>
    <rect width="20" height="36" fill="#009246"/>
    <rect x="20" width="20" height="36" fill="#fff"/>
    <rect x="40" width="20" height="36" fill="#CE2B37"/>
  </svg>
);
export const FlagPT = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={Math.round(size * 0.6)} viewBox="0 0 60 36" style={{ borderRadius: 2, verticalAlign: 'middle' }}>
    <rect width="24" height="36" fill="#006600"/>
    <rect x="24" width="36" height="36" fill="#FF0000"/>
    <circle cx="24" cy="18" r="7" fill="#FFCC00"/>
  </svg>
);
export const FlagNL = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={Math.round(size * 0.6)} viewBox="0 0 60 36" style={{ borderRadius: 2, verticalAlign: 'middle' }}>
    <rect width="60" height="12" fill="#AE1C28"/>
    <rect y="12" width="60" height="12" fill="#fff"/>
    <rect y="24" width="60" height="12" fill="#21468B"/>
  </svg>
);
export const FlagPL = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={Math.round(size * 0.6)} viewBox="0 0 60 36" style={{ borderRadius: 2, verticalAlign: 'middle' }}>
    <rect width="60" height="18" fill="#fff"/>
    <rect y="18" width="60" height="18" fill="#DC143C"/>
  </svg>
);
export const FlagRU = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={Math.round(size * 0.6)} viewBox="0 0 60 36" style={{ borderRadius: 2, verticalAlign: 'middle' }}>
    <rect width="60" height="12" fill="#fff"/>
    <rect y="12" width="60" height="12" fill="#0039A6"/>
    <rect y="24" width="60" height="12" fill="#D52B1E"/>
  </svg>
);
export const FlagZH = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={Math.round(size * 0.6)} viewBox="0 0 60 36" style={{ borderRadius: 2, verticalAlign: 'middle' }}>
    <rect width="60" height="36" fill="#DE2910"/>
    <g fill="#FFDE00"><polygon points="10,4 11.5,8.5 16,8.5 12.3,11 13.8,15.5 10,12.8 6.2,15.5 7.7,11 4,8.5 8.5,8.5"/>
    <polygon points="20,2 20.7,4 22.5,4 21,5 21.5,7 20,6 18.5,7 19,5 17.5,4 19.3,4"/>
    <polygon points="23,6 23.7,8 25.5,8 24,9 24.5,11 23,10 21.5,11 22,9 20.5,8 22.3,8"/>
    <polygon points="23,12 23.7,14 25.5,14 24,15 24.5,17 23,16 21.5,17 22,15 20.5,14 22.3,14"/>
    <polygon points="20,16 20.7,18 22.5,18 21,19 21.5,21 20,20 18.5,21 19,19 17.5,18 19.3,18"/></g>
  </svg>
);
export const FlagJA = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={Math.round(size * 0.6)} viewBox="0 0 60 36" style={{ borderRadius: 2, verticalAlign: 'middle' }}>
    <rect width="60" height="36" fill="#fff"/>
    <circle cx="30" cy="18" r="10" fill="#BC002D"/>
  </svg>
);
export const FlagKO = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={Math.round(size * 0.6)} viewBox="0 0 60 36" style={{ borderRadius: 2, verticalAlign: 'middle' }}>
    <rect width="60" height="36" fill="#fff"/>
    <circle cx="30" cy="18" r="9" fill="#CD2E3A"/>
    <path d="M30 18a4.5 4.5 0 0 1 0-9 4.5 4.5 0 0 0 0 9z" fill="#0047A0"/>
    <path d="M30 18a4.5 4.5 0 0 1 0 9 4.5 4.5 0 0 0 0-9z" fill="#0047A0"/>
    <g stroke="#000" strokeWidth="2.2" strokeLinecap="round">
      <line x1="8" y1="6" x2="16" y2="12"/><line x1="10" y1="4" x2="18" y2="10"/>
      <line x1="44" y1="24" x2="52" y2="30"/><line x1="42" y1="26" x2="50" y2="32"/>
      <line x1="44" y1="6" x2="52" y2="12"/><line x1="42" y1="4" x2="50" y2="10"/>
      <line x1="8" y1="24" x2="16" y2="30"/><line x1="10" y1="26" x2="18" y2="32"/>
    </g>
  </svg>
);
export const FlagAR = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={Math.round(size * 0.6)} viewBox="0 0 60 36" style={{ borderRadius: 2, verticalAlign: 'middle' }}>
    <rect width="60" height="36" fill="#006C35"/>
    <rect x="0" y="0" width="20" height="36" fill="#fff"/>
    <rect x="0" y="0" width="20" height="12" fill="#006C35"/>
    <rect x="0" y="24" width="20" height="12" fill="#006C35"/>
    <text x="10" y="21" textAnchor="middle" fill="#006C35" fontSize="10" fontWeight="bold">ع</text>
  </svg>
);
export const FlagTR = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={Math.round(size * 0.6)} viewBox="0 0 60 36" style={{ borderRadius: 2, verticalAlign: 'middle' }}>
    <rect width="60" height="36" fill="#E30A17"/>
    <circle cx="22" cy="18" r="9" fill="#fff"/>
    <circle cx="25" cy="18" r="7" fill="#E30A17"/>
    <polygon points="35,18 31.5,15.5 32.5,19.5 29,21 33,21" fill="#fff"/>
  </svg>
);

// ── Service logos (filled, no stroke) ──

export const LogoMailserver = ({ size = 28 }: P) => (
  <svg width={size} height={size * 0.74} viewBox="26 299.2 502.41 369.8" fill="none">
    <path fill="#f3ac47" d="M122 490h172l70-27a10 10 0 0 0 6-12l-55-146a10 10 0 0 0-13-5L90 380a10 10 0 0 0-6 12z"/>
    <path fill="#f19a3d" d="m294 490 70-27a10 10 0 0 0 5-5l-149-54-46 86Z"/>
    <path fill="#ffd15c" d="m84 387 150 53 75-140a10 10 0 0 0-7 0L90 380a10 10 0 0 0-6 6z"/>
    <path fill="currentColor" d="M523 462c-1-1-31-20-59-15-7-29-33-47-35-48-4-3-9-2-13 1-2 3-20 23-16 69 1 3 0 7-2 9-1 2-4 3-7 3H36.6c-2.6 0-5.4 1-7.6 3-2 2-3 5-3 8 0 160 117 177 168 177 129 0 219-78 258-148 52-8 74-43 75-45 3-5 1-11-4-14"/>
    <path fill="#42a5f5" d="M445 501c-4 1-7 3-8 6-35 65-120 142-243 142-54 0-142-20-147-147h344c9 0 17-4 23-10 6-7 9-16 8-25-2-21 1-35 4-43 8 7 19 20 19 36 0 4 1 7 5 9 3 2 6 2 10 1 12-7 30-1 42 4-9 10-27 24-57 27"/>
    <path d="M445 491c-4 0-7 2-8 5-35 66-120 142-243 142-52 0-137-18-146-136h-1c5 127 93 147 147 147 123 0 208-77 243-142 1-3 4-5 8-6 30-3 48-17 57-27-3-1-5-2-8-3-10 8-26 17-49 20" opacity=".1"/>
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
export const SERVICE_LOGOS: Record<string, (p: P) => React.JSX.Element> = {
  mailserver: LogoMailserver,
  rspamd: LogoRspamd,
  redis: LogoValkey,
  clamav: LogoClamav,
};
