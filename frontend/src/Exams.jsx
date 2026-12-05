import { useState } from 'react';
import { req } from './api.js';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// Date-only arithmetic in UTC avoids DST/timezone off-by-one errors. Duration is inclusive.
const dateDuration = (start, end) => {
  const parse = (value) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || ''); if (!m) return null; const y=+m[1], mo=+m[2], d=+m[3], stamp=Date.UTC(y,mo-1,d), check=new Date(stamp); return check.getUTCFullYear()===y && check.getUTCMonth()===mo-1 && check.getUTCDate()===d ? stamp : null; };
  const a=parse(start), b=parse(end); return a===null || b===null ? null : Math.floor((b-a)/86400000)+1;
};


function AccountSettings({ user, exams, onClose, onLogout, onChange, onUserUpdate }) {
  const [section, setSection] = useState('profile');
  const [name, setName] = useState(user?.name || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [visible, setVisible] = useState({ current: false, next: false, confirm: false, delete: false });
  const [confirmation, setConfirmation] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ text: '', ok: false });
  const [deleteStep, setDeleteStep] = useState(0);
  const [selectedExamId, setSelectedExamId] = useState(null);
  const activeExams = exams.filter(x => !x.archived);
  const archivedExams = exams.filter(x => x.archived);
  const selectedExam = exams.find(x => x._id === selectedExamId) || null;
  const notice = (text, ok=false) => setMessage({text,ok});

  const saveProfile = async (e) => {
    e.preventDefault(); setMessage({text:'',ok:false});
    if (!name.trim()) return notice('Name cannot be empty.');
    setBusy(true);
    try { const result = await req('/me','PATCH',{name:name.trim()}); onUserUpdate(result); notice('Profile updated successfully.',true); }
    catch (error) { notice(error.message || 'Profile could not be updated.'); }
    finally { setBusy(false); }
  };
  const changePassword = async (e) => {
    e.preventDefault(); setMessage({ text: '', ok: false });
    if (!currentPassword || !newPassword || !confirmPassword) return notice('Complete all password fields.');
    if (newPassword.length < 6 || newPassword.length > 200) return notice('New password must be between 6 and 200 characters.');
    if (newPassword !== confirmPassword) return notice('New password and confirmation do not match.');
    if (newPassword === currentPassword) return notice('Choose a password different from your current password.');
    setBusy(true);
    try { const result = await req('/me/password', 'POST', { currentPassword, newPassword, confirmPassword }); notice(result.message || 'Password changed successfully.', true); setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); }
    catch (error) { notice(error.message || 'Password could not be changed.'); }
    finally { setBusy(false); }
  };
  const deleteAccount = async (e) => {
    e.preventDefault(); setMessage({ text: '', ok: false });
    if (confirmation !== 'DELETE') return notice('Type DELETE exactly to confirm.');
    if (!deletePassword) return notice('Enter your current password.');
    setBusy(true);
    try { const result = await req('/me', 'DELETE', { confirmation, currentPassword: deletePassword }); notice(result.message || 'Account deleted.', true); onLogout(); }
    catch (error) { notice(error.message || 'Account deletion failed.'); }
    finally { setBusy(false); }
  };
  const manageExam = async (id, body) => { setBusy(true); setMessage({text:'',ok:false}); try { await req('/exams/'+id,'PATCH',body); await onChange(id); notice('Exam settings updated.',true); }
    catch(e){notice(e.message || 'Could not update exam.');} finally{setBusy(false);} };
  const renameExam = async ex => { const next=window.prompt('Enter a new exam name',ex.name); if(next===null)return; if(!next.trim())return notice('Exam name cannot be empty.'); await manageExam(ex._id,{name:next.trim()}); };
  const deleteExam = async ex => { if(!window.confirm(`Delete "${ex.name}" and all its progress? This cannot be undone.`))return; setBusy(true); try { await req('/exams/'+ex._id,'DELETE'); setSelectedExamId(null); await onChange(null); notice('Exam deleted. Any remaining active exam has been selected safely.',true); } catch(e){notice(e.message || 'Exam could not be deleted.');} finally{setBusy(false);} };
  const field = (label, value, setter, key, autoComplete) => <label className="mut account-field">{label}<div className="account-password-wrap"><input type={visible[key] ? 'text' : 'password'} value={value} onChange={e=>setter(e.target.value)} autoComplete={autoComplete} required/><button type="button" className="chip" onClick={()=>setVisible(v=>({...v,[key]:!v[key]}))}>{visible[key]?'Hide':'Show'}</button></div></label>;
  const sections = [['profile','My Profile'],['exams','Exam Settings'],['data','Data Management'],['security','Security']];
  return <div className="ovl account-overlay" role="dialog" aria-modal="true" aria-labelledby="account-settings-title"><section className="card account-settings account-settings-wide">
    <div className="row account-head"><div><h2 id="account-settings-title">My Account</h2><p className="mut">{user?.email || 'Your ExamTracker account'}</p></div><button type="button" className="x" onClick={onClose} aria-label="Close My Account">✕</button></div>
    <nav className="account-nav">{sections.map(([key,label])=><button type="button" key={key} className={section===key?'active':''} onClick={()=>{setSection(key);setMessage({text:'',ok:false});}}>{label}</button>)}</nav>
    {section==='profile'&&<div className="account-section"><div className="account-profile"><span className="account-avatar">{(name.trim()||user?.name||user?.email||'U').slice(0,1).toUpperCase()}</span><div><b>{name.trim()||user?.name||'Your profile'}</b><small>{user?.email}</small></div></div><form onSubmit={saveProfile}><label className="mut account-field">Full name<input value={name} onChange={e=>setName(e.target.value)} maxLength={80} required/></label><label className="mut account-field">Email address<input value={user?.email||''} readOnly disabled/></label><div className="account-actions"><button className="btn" disabled={busy}>{busy?'Saving…':'Save Profile'}</button></div></form></div>}
    {section==='exams'&&<div className="account-section"><div className="account-section-title"><div><h3>Your exams</h3><p className="mut">Manage each exam without cluttering your study dashboard.</p></div><button type="button" className="btn" onClick={()=>{onClose();window.dispatchEvent(new CustomEvent('mt-add-exam'));}}>+ Add Exam</button></div>
      {!exams.length&&<p className="mut">No exams have been created yet.</p>}
      <div className="account-exam-list">{activeExams.map(ex=><button type="button" key={ex._id} className={'account-exam-item'+(selectedExamId===ex._id?' selected':'')} onClick={()=>setSelectedExamId(ex._id)}><span><b>{ex.name}</b><small>{ex.primary?'Primary exam':'Additional exam'}</small></span><span>{ex.primary?'PRIMARY':'Manage'}　›</span></button>)}</div>
      {selectedExam&&!selectedExam.archived&&<div className="account-exam-detail"><h4>{selectedExam.name}</h4><p className="mut">{selectedExam.primary?'This is your primary exam.':'You can make this your primary exam.'}</p><div className="account-actions"><button type="button" className="chip" onClick={()=>renameExam(selectedExam)}>Rename</button>{!selectedExam.primary&&<button type="button" className="chip" onClick={()=>manageExam(selectedExam._id,{primary:true})}>Make Primary</button>}<button type="button" className="chip" onClick={()=>manageExam(selectedExam._id,{archived:true})} disabled={selectedExam.primary}>Archive</button><button type="button" className="chip danger" onClick={()=>deleteExam(selectedExam)}>Delete Exam</button></div></div>}
      {archivedExams.length>0&&<details className="account-archived"><summary>Archived exams ({archivedExams.length})</summary>{archivedExams.map(ex=><div key={ex._id}><span>{ex.name}</span><button type="button" className="chip" onClick={()=>manageExam(ex._id,{archived:false})}>Restore</button><button type="button" className="chip danger" onClick={()=>deleteExam(ex)}>Delete</button></div>)}</details>}
    </div>}
    {section==='data'&&<div className="account-section"><h3>Data Management</h3><p className="mut">Export the selected exam using the existing complete CSV export options and JSON backup format.</p><div className="account-data-card"><div><b>Export exam data</b><small>Planner, syllabus, weightage, mock records or complete JSON backup.</small></div><button type="button" className="btn" disabled={!activeExams.length} onClick={()=>{onClose();window.dispatchEvent(new CustomEvent('mt-export-data'));}}>Export Data</button></div></div>}
    {section==='security'&&<div className="account-section"><h3>Security</h3><form onSubmit={changePassword}><h4>Change Password</h4>{field('Current password',currentPassword,setCurrentPassword,'current','current-password')}{field('New password (6–200 characters)',newPassword,setNewPassword,'next','new-password')}{field('Confirm new password',confirmPassword,setConfirmPassword,'confirm','new-password')}<div className="account-actions"><button className="btn" disabled={busy}>{busy?'Saving…':'Update Password'}</button></div></form><div className="account-data-card account-logout"><div><b>Sign out</b><small>End this ExamTracker session on this device.</small></div><button type="button" className="chip" onClick={onLogout}>Log out</button></div><div className="account-danger"><h3>Delete Account</h3><p className="mut">Permanently delete your account and all its exam data.</p><button type="button" className="btn" style={{background:'#e94b65'}} onClick={()=>{setSection('delete');setDeleteStep(1);setMessage({text:'',ok:false});}}>Delete Account</button></div></div>}
    {section==='delete'&&deleteStep===1&&<div className="account-section account-danger"><h3>Are you sure you want to delete your account?</h3><p>This action is permanent and cannot be undone.</p><div className="account-actions"><button type="button" className="chip" onClick={()=>setSection('security')}>Cancel</button><button type="button" className="btn" style={{background:'#e94b65'}} onClick={()=>{setDeleteStep(2);setMessage({text:'',ok:false});}}>Continue</button></div></div>}
    {section==='delete'&&deleteStep===2&&<form className="account-section" onSubmit={deleteAccount}><div className="account-danger"><h3>Final confirmation</h3><p>Type DELETE and enter your current password to permanently remove {user?.email}.</p></div><label className="mut account-field">Type DELETE<input value={confirmation} onChange={e=>setConfirmation(e.target.value)} required/></label>{field('Current password',deletePassword,setDeletePassword,'delete','current-password')}<div className="account-actions"><button type="button" className="chip" onClick={()=>{setSection('security');setDeleteStep(0);}}>Cancel</button><button className="btn" disabled={busy||confirmation!=='DELETE'} style={{background:'#e94b65'}}>{busy?'Deleting…':'Permanently Delete Account'}</button></div></form>}
    {message.text&&<p className={message.ok?'account-message ok':'account-message error'} role="status">{message.text}</p>}
  </section></div>;
}

export function ExamBar({ exams, curId, user, onPick, onAdd, onChange, onLogout, onUserUpdate }) {
  const [accountOpen, setAccountOpen] = useState(false);
  const act = exams.filter(x=>!x.archived).sort((a,b)=>Number(b.primary)-Number(a.primary));
  return <div className="xbar"><div className="card">
    <div className="row exam-header"><b className="brand">📚 ExamTracker</b><div className="exam-header-actions"><span className="mut">Hi, {user?.name||'there'}</span><button className="chip" onClick={()=>setAccountOpen(true)}>My Account</button></div></div>
    <div className="chips exam-picker">{act.map(x=><button key={x._id} className={'chip'+(x._id===curId?' on':'')} onClick={()=>onPick(x._id)}>{x.name}{x.primary&&<span className="badge">PRIMARY</span>}</button>)}<button className="chip add" onClick={onAdd}>+ Add exam</button></div>
  </div>{accountOpen&&<AccountSettings user={user} exams={exams} onClose={()=>setAccountOpen(false)} onLogout={onLogout} onChange={onChange} onUserUpdate={onUserUpdate}/>}</div>;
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
