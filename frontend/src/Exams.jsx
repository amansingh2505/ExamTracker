import { useState } from 'react';
import * as E from './engine.js';
import { req } from './api.js';
import Notifications from './Notifications.jsx';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// Date-only arithmetic in UTC avoids DST/timezone off-by-one errors. Duration is inclusive.
const dateDuration = (start, end) => {
  const parse = (value) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || ''); if (!m) return null; const y=+m[1], mo=+m[2], d=+m[3], stamp=Date.UTC(y,mo-1,d), check=new Date(stamp); return check.getUTCFullYear()===y && check.getUTCMonth()===mo-1 && check.getUTCDate()===d ? stamp : null; };
  const a=parse(start), b=parse(end); return a===null || b===null ? null : Math.floor((b-a)/86400000)+1;
};


const ProfileIcon = ({name}) => {
  const common={width:22,height:22,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round', 'aria-hidden':true};
  const shapes={
    notifications:<><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></>,
    appearance:<><path d="M12 3a9 9 0 1 0 9 9c0-1.1-.9-2-2-2h-1.2a1.8 1.8 0 0 1-1.5-2.8A2 2 0 0 0 14.6 4H12Z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="14" cy="7.5" r="1"/></>,
    export:<><path d="M12 16V3m-5 5 5-5 5 5"/><path d="M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5"/></>,
    about:<><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
    password:<><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></>,
    exams:<><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4m8-4v4M3 9h18M8 13h3m-3 4h7"/></>,
    logout:<><path d="M10 17l5-5-5-5m5 5H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></>,
    delete:<><path d="M3 6h18m-2 0-1 14H6L5 6m4 0V4h6v2m-5 4v6m4-6v6"/></>
  };
  return <svg {...common}>{shapes[name]||shapes.about}</svg>;
};

function AccountSettings({ user, exams, onClose, onLogout, onChange, onUserUpdate }) {
  const [section, setSection] = useState('profile');
  const [name, setName] = useState(user?.name || '');
  const [editingName, setEditingName] = useState(false);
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
    try { const result = await req('/me','PATCH',{name:name.trim()}); onUserUpdate(result); setEditingName(false); notice('Profile updated successfully.',true); }
    catch (error) { notice(error.message || 'Profile could not be updated.'); }
    finally { setBusy(false); }
  };
  const changePassword = async (e) => {
    e.preventDefault(); setMessage({ text: '', ok: false });
    if (!currentPassword || !newPassword || !confirmPassword) return notice('Complete all password fields.');
    if (newPassword.length < 6 || newPassword.length > 20) return notice('New password must be between 6 and 20 characters.');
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
  const field = (label, value, setter, key, autoComplete) => <label className="mut account-field">{label}<div className="account-password-wrap"><input type={visible[key] ? 'text' : 'password'} value={value} onChange={e=>setter(e.target.value)} autoComplete={autoComplete} required minLength={key==='next'||key==='confirm'?6:undefined} maxLength={key==='next'||key==='confirm'?20:200}/><button type="button" className="chip" onClick={()=>setVisible(v=>({...v,[key]:!v[key]}))}>{visible[key]?'Hide':'Show'}</button></div></label>;
  const openSoon = (feature) => { setSection('appearance'); setMessage({text:'',ok:false}); };
  const exportData = () => { onClose(); window.dispatchEvent(new CustomEvent('mt-export-data')); };
  const menuItems = [
    { id:'notifications', icon:'notifications', title:'Notifications', desc:'Manage study reminders & alerts', tone:'violet', action:()=>window.dispatchEvent(new CustomEvent('mt-open-notifications')) },
    { id:'appearance', icon:'appearance', title:'Appearance', desc:'Personalize your ExamTracker experience', tone:'purple', action:()=>openSoon('Appearance') },
    { id:'export', icon:'export', title:'Export Data', desc:'Download your exam records and backup', tone:'green', action:exportData },
    { id:'about', icon:'about', title:'About ExamTracker', desc:'App details, purpose & developer', tone:'blue', action:()=>{setSection('about');setMessage({text:'',ok:false});} },
    { id:'password', icon:'password', title:'Change Password', desc:'Update your account password', tone:'violet', action:()=>{setSection('password');setMessage({text:'',ok:false});} },
    { id:'exams', icon:'exams', title:'Exam Settings', desc:'Manage your exams and primary exam', tone:'orange', action:()=>{setSection('exams');setMessage({text:'',ok:false});} }
  ];
  return <div className="ovl account-overlay" role="dialog" aria-modal="true" aria-labelledby="account-settings-title">
    <section className="card account-settings account-settings-wide account-profile-modal account-redesign">
      <header className="profile-page-header">
        <button type="button" className="profile-back" onClick={section==='profile'?onClose:()=>{setSection('profile');setMessage({text:'',ok:false});}} aria-label={section==='profile'?'Close profile':'Back to profile'}>{section==='profile'?'←':'‹'}</button>
        <h2 id="account-settings-title">My Profile</h2>
        <div className="profile-brand"><span aria-hidden="true">▦</span> ExamTracker</div>
      </header>
      {section==='profile'&&<>
        <div className="profile-identity-card">
          <span className="profile-avatar">{(user?.name || user?.email || 'U').trim().slice(0,1).toUpperCase()}</span>
          <div className="profile-identity-copy"><b>{user?.name || 'Your profile'}</b><small>{user?.email || ''}</small></div>
          <button type="button" className="profile-edit-link" onClick={()=>{setName(user?.name || '');setEditingName(v=>!v);setMessage({text:'',ok:false});}}>{editingName?'Cancel':'Edit'}</button>
        </div>
        {editingName&&<form onSubmit={saveProfile} className="profile-edit-form"><label className="account-field">Full name<input value={name} onChange={e=>setName(e.target.value)} maxLength={80} required/></label><button className="profile-primary-btn" disabled={busy}>{busy?'Saving…':'Save Profile'}</button></form>}
        <div className="profile-menu-card">{menuItems.map(item=><button type="button" className="profile-menu-row" key={item.id} onClick={item.action}><span className={`profile-menu-icon ${item.tone}`}><ProfileIcon name={item.icon}/></span><span className="profile-menu-copy"><b>{item.title}</b><small>{item.desc}</small></span><span className="profile-chevron">›</span></button>)}</div>
        <div className="profile-danger-card">
          <button type="button" className="profile-danger-row" onClick={onLogout}><span className="profile-menu-icon red"><ProfileIcon name="logout"/></span><span className="profile-menu-copy"><b>Logout</b><small>Sign out from your account</small></span></button>
          <button type="button" className="profile-danger-row" onClick={()=>{setSection('delete');setDeleteStep(1);setMessage({text:'',ok:false});}}><span className="profile-menu-icon red"><ProfileIcon name="delete"/></span><span className="profile-menu-copy"><b>Delete Account</b><small>Permanently remove your account and data</small></span><span className="profile-chevron">›</span></button>
        </div>
      </>}
      {section==='password'&&<div className="profile-subpage"><h3>Change Password</h3><p>Choose a strong password to keep your ExamTracker account secure.</p><form onSubmit={changePassword}>{field('Current password',currentPassword,setCurrentPassword,'current','current-password')}{field('New password (6–20 characters)',newPassword,setNewPassword,'next','new-password')}{field('Confirm new password',confirmPassword,setConfirmPassword,'confirm','new-password')}<button className="profile-primary-btn" disabled={busy}>{busy?'Updating…':'Update Password'}</button></form></div>}
      {section==='appearance'&&<div className="profile-subpage profile-appearance"><div className="coming-soon-sticker" aria-hidden="true"><span>🎨</span><i>✨</i><b>🌈</b></div><h3>Appearance</h3><p>We're preparing more ways to personalize your ExamTracker experience.</p><div className="coming-soon-label">Coming soon</div><small>Light, dark and theme preferences will be available here.</small></div>}
      {section==='about'&&<div className="profile-subpage profile-about"><div className="about-hero"><span className="about-logo">▦</span><div><h3>ExamTracker</h3><p>Your focused companion for exam preparation.</p></div></div><div className="about-credit"><span>DEVELOPED BY</span><h3>Aman Singh</h3><p>Created by Aman Singh as an exam-preparation platform to help students plan, track progress, manage backlogs and review mock tests across different exams.</p></div><h4>Built to help you stay on track</h4><div className="about-feature-grid"><article className="about-feature violet"><b>01 · Plan</b><span>Organize study days, subjects and tasks.</span></article><article className="about-feature blue"><b>02 · Track</b><span>Follow syllabus progress and daily completion.</span></article><article className="about-feature green"><b>03 · Recover</b><span>Manage backlog and schedule recovery sessions.</span></article><article className="about-feature orange"><b>04 · Review</b><span>Review mock tests, weightage and progress.</span></article></div><p className="about-footer">Created on <strong>02-12-2026</strong> · Made for consistent preparation, one study day at a time.</p></div>}
      {section==='exams'&&<div className="account-section profile-subpage"><div className="account-section-title"><div><h3>Your exams</h3><p className="mut">Manage each exam without cluttering your study dashboard.</p></div><button type="button" className="profile-primary-btn" onClick={()=>{onClose();window.dispatchEvent(new CustomEvent('mt-add-exam'));}}>+ Add Exam</button></div>
        {!exams.length&&<p className="mut">No exams have been created yet.</p>}
        <div className="account-exam-list">{activeExams.map(ex=><button type="button" key={ex._id} className={'account-exam-item'+(selectedExamId===ex._id?' selected':'')} onClick={()=>setSelectedExamId(ex._id)}><span><b>{ex.name}</b><small>{ex.primary?'Primary exam':'Additional exam'}</small></span><span>{ex.primary?'PRIMARY':'Manage'}　›</span></button>)}</div>
        {selectedExam&&!selectedExam.archived&&<div className="account-exam-detail"><h4>{selectedExam.name}</h4><p className="mut">{selectedExam.primary?'This is your primary exam.':'You can make this your primary exam.'}</p><div className="account-actions"><button type="button" className="chip" onClick={()=>renameExam(selectedExam)}>Rename</button>{!selectedExam.primary&&<button type="button" className="chip" onClick={()=>manageExam(selectedExam._id,{primary:true})}>Make Primary</button>}<button type="button" className="chip" onClick={()=>manageExam(selectedExam._id,{archived:true})} disabled={selectedExam.primary}>Archive</button><button type="button" className="chip danger" onClick={()=>deleteExam(selectedExam)}>Delete Exam</button></div></div>}
        {archivedExams.length>0&&<details className="account-archived"><summary>Archived exams ({archivedExams.length})</summary>{archivedExams.map(ex=><div key={ex._id}><span>{ex.name}</span><button type="button" className="chip" onClick={()=>manageExam(ex._id,{archived:false})}>Restore</button><button type="button" className="chip danger" onClick={()=>deleteExam(ex)}>Delete</button></div>)}</details>}
      </div>}
      {section==='delete'&&deleteStep===1&&<div className="profile-subpage account-danger"><h3>Delete your account?</h3><p>This permanently removes your account and associated exam data. This action cannot be undone.</p><div className="account-actions"><button type="button" className="chip" onClick={()=>{setSection('profile');setDeleteStep(0);}}>Cancel</button><button type="button" className="profile-delete-btn" onClick={()=>{setDeleteStep(2);setMessage({text:'',ok:false});}}>Continue</button></div></div>}
      {section==='delete'&&deleteStep===2&&<form className="profile-subpage" onSubmit={deleteAccount}><h3>Confirm account deletion</h3><p>Type DELETE and enter your current password to permanently remove {user?.email}.</p><label className="account-field">Type DELETE<input value={confirmation} onChange={e=>setConfirmation(e.target.value)} required/></label>{field('Current password',deletePassword,setDeletePassword,'delete','current-password')}<div className="account-actions"><button type="button" className="chip" onClick={()=>{setSection('profile');setDeleteStep(0);}}>Cancel</button><button className="profile-delete-btn" disabled={busy||confirmation!=='DELETE'}>{busy?'Deleting…':'Permanently Delete Account'}</button></div></form>}
      {message.text&&<p className={message.ok?'account-message ok':'account-message error'} role="status">{message.text}</p>}
    </section>
  </div>;
}

export function ExamBar({ exams, curId, user, onPick, onAdd, onChange, onLogout, onUserUpdate }) {
  const [accountOpen, setAccountOpen] = useState(false);
  const act = exams.filter(x=>!x.archived).sort((a,b)=>Number(b.primary)-Number(a.primary));
  const isAdmin = String(user?.role || '').toUpperCase() === 'ADMIN';
  const greetingName = isAdmin ? 'Admin' : (user?.name?.trim()?.split(/\s+/)[0] || 'User');
  return <div className="xbar"><div className="card">
    <div className="exam-header">
      <div className="exam-header-top"><b className="brand">📚 ExamTracker</b><button className="chip profile-header-button" onClick={()=>setAccountOpen(true)}>My Profile</button></div>
      <div className="exam-header-bottom"><span className="mut greeting-text">Hi, {greetingName}</span><Notifications examId={curId} userId={user?._id || user?.id || user?.email}/></div>
    </div>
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
