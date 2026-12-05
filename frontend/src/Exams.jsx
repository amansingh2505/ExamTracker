import { useState } from 'react';
import * as E from './engine.js';
import { req } from './api.js';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// Date-only arithmetic in UTC avoids DST/timezone off-by-one errors. Duration is inclusive.
const dateDuration = (start, end) => {
  const parse = (value) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || ''); if (!m) return null; const y=+m[1], mo=+m[2], d=+m[3], stamp=Date.UTC(y,mo-1,d), check=new Date(stamp); return check.getUTCFullYear()===y && check.getUTCMonth()===mo-1 && check.getUTCDate()===d ? stamp : null; };
  const a=parse(start), b=parse(end); return a===null || b===null ? null : Math.floor((b-a)/86400000)+1;
};


function AccountSettings({ user, onClose, onLogout }) {
  const [section, setSection] = useState('home');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [visible, setVisible] = useState({ current: false, next: false, confirm: false, delete: false });
  const [confirmation, setConfirmation] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ text: '', ok: false });
  const [deleteStep, setDeleteStep] = useState(0);

  const changePassword = async (e) => {
    e.preventDefault();
    setMessage({ text: '', ok: false });
    if (!currentPassword || !newPassword || !confirmPassword) return setMessage({ text: 'Complete all password fields.', ok: false });
    if (newPassword.length < 6 || newPassword.length > 200) return setMessage({ text: 'New password must be between 6 and 200 characters.', ok: false });
    if (newPassword !== confirmPassword) return setMessage({ text: 'New password and confirmation do not match.', ok: false });
    if (newPassword === currentPassword) return setMessage({ text: 'Choose a password different from your current password.', ok: false });
    setBusy(true);
    try {
      const result = await req('/me/password', 'POST', { currentPassword, newPassword, confirmPassword });
      setMessage({ text: result.message || 'Password changed successfully.', ok: true });
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
    } catch (error) {
      setMessage({ text: error.message || 'Password could not be changed. Please try again.', ok: false });
    } finally { setBusy(false); }
  };

  const deleteAccount = async (e) => {
    e.preventDefault();
    setMessage({ text: '', ok: false });
    if (confirmation !== 'DELETE') return setMessage({ text: 'Type DELETE exactly to confirm.', ok: false });
    if (!deletePassword) return setMessage({ text: 'Enter your current password.', ok: false });
    setBusy(true);
    try {
      const result = await req('/me', 'DELETE', { confirmation, currentPassword: deletePassword });
      setMessage({ text: result.message || 'Account deleted.', ok: true });
      // The server has confirmed deletion. Clear the local session only now.
      onLogout();
    } catch (error) {
      setMessage({ text: error.message || 'Account deletion failed. Your account has not been signed out.', ok: false });
    } finally { setBusy(false); }
  };

  const field = (label, value, setter, key, autoComplete) => (
    <label className="mut account-field">{label}
      <div className="account-password-wrap">
        <input type={visible[key] ? 'text' : 'password'} value={value} onChange={(e) => setter(e.target.value)} autoComplete={autoComplete} required />
        <button type="button" className="chip" onClick={() => setVisible((v) => ({ ...v, [key]: !v[key] }))}>{visible[key] ? 'Hide' : 'Show'}</button>
      </div>
    </label>
  );

  return (
    <div className="ovl account-overlay" role="dialog" aria-modal="true" aria-labelledby="account-settings-title">
      <section className="card account-settings">
        <div className="row account-head">
          <div><h2 id="account-settings-title">Account Settings</h2><p className="mut">{user?.email || 'Your ExamTracker account'}</p></div>
          <button type="button" className="x" onClick={onClose} aria-label="Close account settings">✕</button>
        </div>
        {section === 'home' && <>
          <p className="mut">Manage your account credentials and personal data.</p>
          <button type="button" className="btn account-action" onClick={() => { setMessage({ text: '', ok: false }); setSection('password'); }}>Change Password</button>
          <div className="account-danger">
            <h3>Delete Account</h3>
            <p className="mut">Permanently delete your account and its ExamTracker exam data.</p>
            <button type="button" className="btn" style={{ background: '#e94b65' }} onClick={() => { setSection('delete'); setDeleteStep(1); setMessage({ text: '', ok: false }); }}>Delete Account</button>
          </div>
        </>}
        {section === 'password' && <form onSubmit={changePassword}>
          <h3>Change Password</h3>
          {field('Current password', currentPassword, setCurrentPassword, 'current', 'current-password')}
          {field('New password (6–200 characters)', newPassword, setNewPassword, 'next', 'new-password')}
          {field('Confirm new password', confirmPassword, setConfirmPassword, 'confirm', 'new-password')}
          <div className="account-actions"><button type="button" className="chip" disabled={busy} onClick={() => { setSection('home'); setMessage({ text: '', ok: false }); }}>Cancel</button><button className="btn" disabled={busy} style={{ background: 'linear-gradient(135deg,#7c5cff,#ff6b9d)' }}>{busy ? 'Saving…' : 'Save Changes'}</button></div>
        </form>}
        {section === 'delete' && deleteStep === 1 && <>
          <div className="account-danger">
            <h3>Are you sure you want to delete your account?</h3>
            <p>This action is permanent. You will lose access to this account and its saved exam plans, syllabus progress, imported syllabus data, preferences and other exam records. This cannot be undone.</p>
          </div>
          <div className="account-actions"><button type="button" className="chip" onClick={() => { setSection('home'); setDeleteStep(0); }}>Cancel</button><button type="button" className="btn" style={{ background: '#e94b65' }} onClick={() => { setDeleteStep(2); setMessage({ text: '', ok: false }); }}>Continue</button></div>
        </>}
        {section === 'delete' && deleteStep === 2 && <form onSubmit={deleteAccount}>
          <div className="account-danger">
            <h3>Final confirmation</h3>
            <p>Account to be deleted: <strong>{user?.email || 'Signed-in account'}</strong></p>
            <p>To confirm, type <strong>DELETE</strong> and enter your current password.</p>
          </div>
          <label className="mut account-field">Type DELETE<input value={confirmation} onChange={(e) => setConfirmation(e.target.value)} autoComplete="off" required /></label>
          {field('Current password', deletePassword, setDeletePassword, 'delete', 'current-password')}
          <div className="account-actions"><button type="button" className="chip" disabled={busy} onClick={() => { setSection('home'); setDeleteStep(0); setConfirmation(''); setDeletePassword(''); }}>Cancel</button><button className="btn" disabled={busy || confirmation !== 'DELETE'} style={{ background: '#e94b65' }}>{busy ? 'Deleting…' : 'Permanently Delete Account'}</button></div>
        </form>}
        {message.text && <p className={message.ok ? 'account-message ok' : 'account-message error'} role="status">{message.text}</p>}
      </section>
    </div>
  );
}

export function ExamBar({ exams, curId, user, onPick, onAdd, onChange, onLogout }) {
  const [arch, setArch] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const act = exams.filter((x) => !x.archived).sort((a, b) => b.primary - a.primary);
  const old = exams.filter((x) => x.archived);
  const cur = act.find((x) => x._id === curId);
  const run = async (fn, pick) => { try { await fn(); await onChange(pick); } catch (e) { alert(e.message); } };
  const patch = (id, body) => req('/exams/' + id, 'PATCH', body);
  return (
    <div className="xbar"><div className="card">
      <div className="row"><b className="brand">📚 ExamTracker</b><span className="mut">{user ? `Hi, ${user.name}` : ''} <button className="chip" onClick={() => setAccountOpen(true)}>Account Settings</button> <button className="chip" onClick={onLogout}>Log out</button></span></div>
      <div className="chips">
        {act.map((x) => <button key={x._id} className={'chip' + (x._id === curId ? ' on' : '')} onClick={() => onPick(x._id)}>{x.name}{x.primary && <span className="badge">PRIMARY</span>}</button>)}
        <button className="chip add" onClick={onAdd}>+ Add exam</button>
      </div>
      {cur && <div className="chips sm">
        <button className="chip" onClick={() => { const n = prompt('Rename exam', cur.name); if (n && n.trim()) run(() => patch(cur._id, { name: n.trim() }), cur._id); }}>✏️ Rename</button>
        {!cur.primary && <button className="chip" onClick={() => run(() => patch(cur._id, { primary: true }), cur._id)}>⭐ Make primary</button>}
        {!cur.primary && <button className="chip" onClick={() => { if (confirm(`Archive "${cur.name}"? You can restore it later.`)) run(() => patch(cur._id, { archived: true })); }}>🗄 Archive</button>}
        <button className="chip" onClick={() => { if (confirm(`Delete "${cur.name}" and all its progress? This cannot be undone.`)) run(() => req('/exams/' + cur._id, 'DELETE')); }}>🗑 Delete</button>
      </div>}
      {old.length > 0 && <div className="chips sm"><button className="chip" onClick={() => setArch(!arch)}>Archived ({old.length})</button>
        {arch && old.map((x) => <span key={x._id} className="mut">{x.name} <button className="chip" onClick={() => run(() => patch(x._id, { archived: false }), x._id)}>Restore</button></span>)}</div>}
    </div>{accountOpen && <AccountSettings user={user} onClose={() => setAccountOpen(false)} onLogout={onLogout} />}</div>
  );
}

export function AddExam({ first, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [tpl, setTpl] = useState('blank');
  const [start, setStart] = useState(today());
  const [days, setDays] = useState(45);
  const [exam, setExam] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [primary, setPrimary] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const dateDays = exam ? dateDuration(start, exam) : null;
  const dateOrderInvalid = !!exam && (dateDays === null || dateDays < 1);
  const effectiveDays = exam ? dateDays : Number(days);
  const go = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      let plan = null, extra = {};
      if (tpl === 'csv') { if (!file) throw new Error('Choose a CSV file first'); const csvText = await file.text(); const check = E.previewCSV(csvText); if (!check.total) throw new Error('No valid CSV records were found. Correct the errors shown in the preview.'); const init = E.initialFromCSV(csvText); plan = init.plan; extra = init; }
      if (tpl === 'blank') { const n = Math.round(effectiveDays); if (dateOrderInvalid) throw new Error('End date must be the same as or later than the start date.'); if (!(n >= 1 && n <= 400)) throw new Error('Duration must be 1 to 400 days'); plan = E.blankPlan(start, n, exam); }
      const j = await req('/exams', 'POST', { name: name.trim(), primary, data: { d: {}, m: {}, s: {}, b: [], ob: 1, ...extra, plan } });
      onCreated(j._id);
    } catch (x) { setErr(x.message); }
    setBusy(false);
  };
  const T = ({ id, children }) => <button type="button" className={'chip' + (tpl === id ? ' on' : '')} onClick={() => setTpl(id)}>{children}</button>;
  return (
    <div className="ovl"><form className="card" onSubmit={go}>
      {!first && <div style={{ textAlign: 'right' }}><button type="button" className="x" onClick={onClose}>✕</button></div>}
      <h2>{first ? 'What exam are you preparing for?' : 'Add an exam'}</h2>
      <p className="mut">Every exam gets its own dashboard, calendar, checklist and progress.</p>
      <label className="mut">Exam name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. GATE CSE, UPSC, SSC, DSA" maxLength={80} required /></label>
      <p className="mut" style={{ marginBottom: 6 }}>How do you want to start?</p>
      <div className="chips"><T id="blank">Blank plan</T><T id="csv">Import CSV</T><T id="gate">GATE CSE 2027 template</T></div>
      {tpl === 'blank' && <div className="fg">
        <label className="mut">Start date<input type="date" value={start} onChange={(e) => setStart(e.target.value)} required /></label>
        <label className="mut">Duration (days){exam ? <input type="number" value={dateDays !== null && dateDays > 0 ? dateDays : ''} readOnly aria-readonly="true" /> : <input type="number" min="1" max="400" value={days} onChange={(e) => setDays(e.target.value)} required />}</label>
        <label className="mut">Exam / end date (optional)<input type="date" value={exam} onChange={(e) => setExam(e.target.value)} /></label>{dateOrderInvalid && <div className="csv-errors" role="alert">End date must be the same as or later than the start date. Duration cannot be calculated.</div>}{exam && !dateOrderInvalid && <p className="mut" style={{ gridColumn: '1 / -1', margin: 0 }}>Duration is calculated automatically and includes both the start and end dates.</p>}</div>}
      {tpl === 'csv' && <div className="csv-import"><label className="mut">Choose CSV file<input type="file" accept=".csv,text/csv" onChange={async (e) => { const f=e.target.files?.[0]||null; setFile(f); setPreview(null); setErr(''); if(f){ try { setPreview(E.previewCSV(await f.text())); } catch(x) { setErr(x.message); } } }} /></label>
        <p className="mut">Import a syllabus using the simple Subject,Topic format, or use the universal CSV for planner, syllabus, weightage and mock records. <a className="lnk" onClick={E.sampleCSV}>Download universal sample</a> · <a className="lnk" onClick={E.sampleSyllabusCSV}>Download syllabus CSV template</a></p>
        {preview && <div className="csv-preview"><b>Import preview · {preview.kind}</b><div className="csv-counts">{[['Planner',preview.counts.planner],['Syllabus',preview.counts.syllabus],['Weightage',preview.counts.weightage],['Mocks',preview.counts.mocks]].map(([label,count])=><span key={label}>{label}: <strong>{count}</strong></span>)}</div><p className="mut">{preview.total} valid record(s) · {preview.duplicates} duplicate row(s) will be skipped.</p>{preview.errors.length>0 && <div className="csv-errors"><b>{preview.errors.length} invalid row(s) need correction:</b><ul>{preview.errors.slice(0,8).map((x,i)=><li key={i}>{x}</li>)}</ul>{preview.errors.length>8 && <span>…and {preview.errors.length-8} more</span>}</div>}{preview.total===0 && <p className="csv-errors">No valid records. Correct the CSV before creating the exam.</p>}</div>}</div>}
      {tpl === 'gate' && <p className="mut">Uses the built-in 45-day plan (2 Dec 2026 to 15 Jan 2027) with the full GATE syllabus and weightage.</p>}
      {!first && <label className="mut" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" style={{ width: 18 }} checked={primary} onChange={(e) => setPrimary(e.target.checked)} />Make this my primary exam</label>}
      {err && <div style={{ color: '#ff4d6d', fontWeight: 600, margin: '8px 0' }}>{err}</div>}
      <button className="btn" disabled={busy} style={{ background: 'linear-gradient(135deg,#7c5cff,#ff6b9d)', width: '100%', marginTop: 12 }}>{busy ? 'Creating…' : 'Create dashboard'}</button>
    </form></div>
  );
}
