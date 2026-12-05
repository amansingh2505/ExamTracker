import { useState } from 'react';
import { req, setTok } from './api.js';

const emptyForm = { name: '', email: '', password: '', confirmPassword: '', token: '' };

export default function Auth({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState(emptyForm);
  const [remember, setRemember] = useState(true);
  const [visible, setVisible] = useState({ password: false, confirmPassword: false });
  const [msg, setMsg] = useState({ t: '', ok: false });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((old) => ({ ...old, [k]: e.target.value }));
  const switchMode = (next) => {
    setMode(next);
    setMsg({ t: '', ok: false });
    setVisible({ password: false, confirmPassword: false });
    setF((old) => ({ ...old, password: '', confirmPassword: '', token: next === 'reset' ? old.token : '' }));
  };
  const titles = { login: 'Welcome back', register: 'Create your tracker', forgot: 'Forgot password', reset: 'Set a new password' };

  const submit = async (e) => {
    e.preventDefault();
    setMsg({ t: '', ok: false });
    if ((mode === 'register' || mode === 'reset') && f.password.length > 20) {
      setMsg({ t: 'Password must be between 6 and 20 characters.', ok: false }); return;
    }
    if ((mode === 'register' || mode === 'reset') && f.password.length < 6) {
      setMsg({ t: 'Password must be between 6 and 20 characters.', ok: false }); return;
    }
    if ((mode === 'register' || mode === 'reset') && f.password !== f.confirmPassword) {
      setMsg({ t: 'Password and confirmation do not match.', ok: false }); return;
    }
    setBusy(true);
    try {
      if (mode === 'forgot') {
        const j = await req('/auth/forgot', 'POST', { email: f.email });
        setMsg({ t: j.message, ok: true });
        setMode('reset');
        setF((old) => ({ ...old, password: '', confirmPassword: '', token: '' }));
      } else if (mode === 'reset') {
        const j = await req('/auth/reset', 'POST', { token: f.token, password: f.password, confirmPassword: f.confirmPassword });
        setMsg({ t: j.message, ok: true });
        setF((old) => ({ ...old, password: '', confirmPassword: '', token: '' }));
        setMode('login');
      } else if (mode === 'register') {
        const j = await req('/auth/register', 'POST', { name: f.name, email: f.email, password: f.password, confirmPassword: f.confirmPassword, remember });
        setTok(j.token, remember); onAuth(j.token);
      } else {
        const j = await req('/auth/login', 'POST', { email: f.email, password: f.password, remember });
        setTok(j.token, remember); onAuth(j.token);
      }
    } catch (err) {
      setMsg({ t: err.message, ok: false });
    } finally { setBusy(false); }
  };

  const passwordField = (key, placeholder, autoComplete) => (
    <div className="auth-password-wrap">
      <input name={key} type={visible[key] ? 'text' : 'password'} autoComplete={autoComplete}
        placeholder={placeholder} value={f[key]} onChange={set(key)} required minLength={6} maxLength={mode === 'login' ? 200 : 20} />
      <button type="button" className="chip" onClick={() => setVisible((old) => ({ ...old, [key]: !old[key] }))}
        aria-label={`${visible[key] ? 'Hide' : 'Show'} ${key === 'password' ? 'password' : 'password confirmation'}`}>
        {visible[key] ? 'Hide' : 'Show'}
      </button>
    </div>
  );

  return (
    <form className="card auth" onSubmit={submit}>
      <h2>📚 {titles[mode]}</h2>
      <p className="mut">ExamTracker: your private exam planner, saved on the server.</p>
      {mode === 'register' && <input name="name" autoComplete="name" placeholder="Your name" value={f.name} onChange={set('name')} required />}
      {mode !== 'reset' && <input name="email" type="email" autoComplete="username" placeholder="Email" value={f.email} onChange={set('email')} required />}
      {mode === 'reset' && <input name="token" placeholder="Reset code" value={f.token} onChange={set('token')} required />}
      {mode !== 'forgot' && <>
        {passwordField('password', mode === 'reset' ? 'New password (6–20 characters)' : 'Password (6–20 characters)', mode === 'login' ? 'current-password' : 'new-password')}
        {(mode === 'register' || mode === 'reset') && passwordField('confirmPassword', 'Confirm password', 'new-password')}
      </>}
      {(mode === 'login' || mode === 'register') && <label className="mut" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" style={{ width: 18 }} checked={remember} onChange={(e) => setRemember(e.target.checked)} />Remember me</label>}
      {msg.t && <div role="alert" style={{ color: msg.ok ? '#18a37f' : '#ff4d6d', fontWeight: 600, margin: '8px 0' }}>{msg.t}</div>}
      <button className="btn" disabled={busy} style={{ background: 'linear-gradient(135deg,#7c5cff,#ff6b9d)', width: '100%', marginTop: 8 }}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : mode === 'register' ? 'Sign up' : mode === 'forgot' ? 'Send reset code' : 'Reset password'}</button>
      <p className="mut" style={{ textAlign: 'center' }}>
        {mode === 'login' && <><a className="lnk" onClick={() => switchMode('forgot')}>Forgot password?</a> · <a className="lnk" onClick={() => switchMode('register')}>Create account</a></>}
        {mode !== 'login' && <a className="lnk" onClick={() => switchMode('login')}>Back to log in</a>}
      </p>
    </form>
  );
}
