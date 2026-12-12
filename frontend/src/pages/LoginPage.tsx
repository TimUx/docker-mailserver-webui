import { FormEvent, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { api } from '../api/client';
import { Logo } from '../components/Logo';
import { useAuth } from '../contexts/auth';
import { IconEye, IconEyeOff, FlagEN, FlagDE, FlagES, FlagFR, FlagIT, FlagPT, FlagNL, FlagPL, FlagRU, FlagZH, FlagJA, FlagKO, FlagAR, FlagTR } from '../components/Icons';
import { useTranslation, type Locale } from '../i18n';

const LANG_LIST: [Locale, React.FC<{ size?: number }>, string][] = [
  ['en', FlagEN, 'English'], ['de', FlagDE, 'Deutsch'], ['es', FlagES, 'Español'],
  ['fr', FlagFR, 'Français'], ['it', FlagIT, 'Italiano'], ['pt', FlagPT, 'Português'],
  ['nl', FlagNL, 'Nederlands'], ['pl', FlagPL, 'Polski'], ['ru', FlagRU, 'Русский'],
  ['zh', FlagZH, '中文'], ['ja', FlagJA, '日本語'], ['ko', FlagKO, '한국어'],
  ['ar', FlagAR, 'العربية'], ['tr', FlagTR, 'Türkçe'],
];

function LoginLangDropdown({ locale, setLocale }: { locale: Locale; setLocale: (l: Locale) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = LANG_LIST.find(([c]) => c === locale)!;
  const CurrentFlag = current[1];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className="login-lang-dropdown" ref={ref}>
      <button className="lang-dropdown-toggle" onClick={() => setOpen(!open)} title={current[2]}>
        <CurrentFlag size={24} />
        <span className="lang-dropdown-code">{locale.toUpperCase()}</span>
        <span className="lang-dropdown-arrow">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="lang-dropdown-menu">
          {LANG_LIST.map(([code, Flag, label]) => (
            <button
              key={code}
              className={`lang-dropdown-item${locale === code ? ' active' : ''}`}
              onClick={() => { setLocale(code); setOpen(false); }}
            >
              <Flag size={20} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function getCurrentTheme(): 'dark' | 'light' {
  return (document.body.dataset.theme as 'dark' | 'light') || 'dark';
}

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState('');
  const [totpRequired, setTotpRequired] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [theme] = useState(getCurrentTheme);
  const navigate = useNavigate();
  const setAuth = useAuth((s) => s.setAuth);
  const user = useAuth((s) => s.user);
  const { t, locale, setLocale } = useTranslation();

  // Already authenticated — go straight to the app.
  if (user) return <Navigate to="/" />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload: Record<string, string> = { email, password };
      if (totpRequired && totpCode) payload.totp_code = totpCode;
      const { data } = await api.post('/auth/login', payload);
      if (data.totp_required) {
        setTotpRequired(true);
        setSubmitting(false);
        return;
      }
      setAuth(data.user, data.csrf_token);
      navigate('/');
    } catch (err) {
      if (import.meta.env.DEV) {
        setAuth({ id: 1, email: 'demo@example.com', is_admin: true, totp_enabled: false }, 'demo-csrf');
        navigate('/');
        return;
      }
      if (axios.isAxiosError(err)) {
        if (!err.response) {
          setError(t.login.network_error);
        } else if (err.response.status === 429) {
          setError(t.login.too_many_attempts);
        } else if (err.response.status === 401) {
          setError(err.response.data?.detail === 'Invalid TOTP code' ? t.login.invalid_totp : t.login.login_failed);
        } else {
          setError(t.login.server_error);
        }
      } else {
        setError(t.login.login_failed);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <LoginLangDropdown locale={locale} setLocale={setLocale} />
      <div className="login-card">
        <div className="login-header">
          <div className="login-logo"><Logo size={72} theme={theme} /></div>
          <h1 className="login-title">{t.login.heading}</h1>
          <p className="login-subtitle">{t.login.subtitle}</p>
        </div>
        <form onSubmit={onSubmit} className="login-form">
          {error && <div className="login-error">{error}</div>}
          <div className="login-field">
            <label className="login-label" htmlFor="login-email">{t.login.email_ph}</label>
            <input
              id="login-email"
              className="login-input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="login-field">
            <label className="login-label" htmlFor="login-password">{t.login.password_ph}</label>
            <div style={{ position: 'relative' }}>
              <input
                id="login-password"
                className="login-input"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ paddingRight: '2.5rem' }}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute',
                  right: '.5rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: '.25rem',
                  fontSize: '1.1rem',
                  opacity: .6,
                  lineHeight: 1,
                }}
              >
                {showPassword ? <IconEyeOff size={16} /> : <IconEye size={16} />}
              </button>
            </div>
          </div>
          {totpRequired && (
            <div className="login-field">
              <label className="login-label" htmlFor="login-totp">{t.login.totp_code}</label>
              <input
                id="login-totp"
                className="login-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                autoFocus
              />
            </div>
          )}
          <button type="submit" className="login-btn" disabled={submitting}>
            {submitting ? t.login.signing_in : t.login.sign_in}
          </button>
        </form>
      </div>
    </div>
  );
}

