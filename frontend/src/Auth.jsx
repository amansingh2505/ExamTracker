import { useState } from 'react';
import { req, setTok } from './api.js';

export default function Auth({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', email: '', password: '', token: '' });
  const [remember, setRemember] = useState(true);
  const [msg, setMsg] = useState({ t: '', ok: false });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const titles = { login: 'Welcome back', register: 'Create your tracker', forgot: 'Forgot password', reset: 'Set a new password' };
  const submit = async (e) => {
    e.preventDefault(); setMsg({ t: '' }); setBusy(true);
    try {
      if (mode === 'forgot') { const j = await req('/auth/forgot', 'POST', { email: f.email }); setMsg({ t: j.message, ok: true }); setMode('reset'); }
      else if (mode === 'reset') { const j = await req('/auth/reset', 'POST', { token: f.token, password: f.password }); setMsg({ t: j.message, ok: true }); setMode('login'); }
      else { const j = await req('/auth/' + mode, 'POST', { name: f.name, email: f.email, password: f.password, remember }); setTok(j.token, remember); onAuth(j.token); }
    } catch (err) { setMsg({ t: err.message, ok: false }); }
    setBusy(false);
  };
  return (
    <form className="card auth" onSubmit={submit}>
      <h2>📚 {titles[mode]}</h2>
      <p className="mut">ExamTracker: your private exam planner, saved on the server.</p>
      {mode === 'register' && <input name="name" autoComplete="name" placeholder="Your name" value={f.name} onChange={set('name')} required />}
      {mode !== 'reset' && <input name="email" type="email" autoComplete="username" placeholder="Email" value={f.email} onChange={set('email')} required />}
      {mode === 'reset' && <input name="token" placeholder="Reset code" value={f.token} onChange={set('token')} required />}
      {mode !== 'forgot' && <input name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'reset' ? 'New password (6+ characters)' : 'Password (6+ characters)'} value={f.password} onChange={set('password')} required />}
      {(mode === 'login' || mode === 'register') && <label className="mut" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" style={{ width: 18 }} checked={remember} onChange={(e) => setRemember(e.target.checked)} />Remember me</label>}
      {msg.t && <div style={{ color: msg.ok ? '#18a37f' : '#ff4d6d', fontWeight: 600, margin: '8px 0' }}>{msg.t}</div>}
      <button className="btn" disabled={busy} style={{ background: 'linear-gradient(135deg,#7c5cff,#ff6b9d)', width: '100%', marginTop: 8 }}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : mode === 'register' ? 'Sign up' : mode === 'forgot' ? 'Send reset code' : 'Reset password'}</button>
      <p className="mut" style={{ textAlign: 'center' }}>
        {mode === 'login' && <><a className="lnk" onClick={() => setMode('forgot')}>Forgot password?</a> · <a className="lnk" onClick={() => setMode('register')}>Create account</a></>}
        {mode !== 'login' && <a className="lnk" onClick={() => setMode('login')}>Back to log in</a>}
      </p>
    </form>
  );
}
