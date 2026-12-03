import { useState } from 'react';
import * as E from './engine.js';
import { req } from './api.js';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function ExamBar({ exams, curId, user, onPick, onAdd, onChange, onLogout }) {
  const [arch, setArch] = useState(false);
  const act = exams.filter((x) => !x.archived).sort((a, b) => b.primary - a.primary);
  const old = exams.filter((x) => x.archived);
  const cur = act.find((x) => x._id === curId);
  const run = async (fn, pick) => { try { await fn(); await onChange(pick); } catch (e) { alert(e.message); } };
  const patch = (id, body) => req('/exams/' + id, 'PATCH', body);
  return (
    <div className="xbar"><div className="card">
      <div className="row"><b className="brand">📚 ExamTracker</b><span className="mut">{user ? `Hi, ${user.name}` : ''} <button className="chip" onClick={onLogout}>Log out</button></span></div>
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
    </div></div>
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
  const go = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      let plan = null, extra = {};
      if (tpl === 'csv') { if (!file) throw new Error('Choose a CSV file first'); const csvText = await file.text(); const check = E.previewCSV(csvText); if (!check.total) throw new Error('No valid CSV records were found. Correct the errors shown in the preview.'); const init = E.initialFromCSV(csvText); plan = init.plan; extra = init; }
      if (tpl === 'blank') { const n = Math.round(+days); if (!(n >= 1 && n <= 400)) throw new Error('Duration must be 1 to 400 days'); plan = E.blankPlan(start, n, exam); }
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
        <label className="mut">Duration (days)<input type="number" min="1" max="400" value={days} onChange={(e) => setDays(e.target.value)} required /></label>
        <label className="mut">Exam / event date (optional)<input type="date" value={exam} onChange={(e) => setExam(e.target.value)} /></label></div>}
      {tpl === 'csv' && <div className="csv-import"><label className="mut">Choose CSV file<input type="file" accept=".csv,text/csv" onChange={async (e) => { const f=e.target.files?.[0]||null; setFile(f); setPreview(null); setErr(''); if(f){ try { setPreview(E.previewCSV(await f.text())); } catch(x) { setErr(x.message); } } }} /></label>
        <p className="mut">One universal CSV can include planner, syllabus, weightage and mock records. Older planner CSV files are also supported. <a className="lnk" onClick={E.sampleCSV}>Download sample CSV</a></p>
        {preview && <div className="csv-preview"><b>Import preview · {preview.kind}</b><div className="csv-counts">{[['Planner',preview.counts.planner],['Syllabus',preview.counts.syllabus],['Weightage',preview.counts.weightage],['Mocks',preview.counts.mocks]].map(([label,count])=><span key={label}>{label}: <strong>{count}</strong></span>)}</div><p className="mut">{preview.total} valid record(s) · {preview.duplicates} duplicate row(s) will be skipped.</p>{preview.errors.length>0 && <div className="csv-errors"><b>{preview.errors.length} invalid row(s) will be skipped:</b><ul>{preview.errors.slice(0,8).map((x,i)=><li key={i}>{x}</li>)}</ul>{preview.errors.length>8 && <span>…and {preview.errors.length-8} more</span>}</div>}{preview.total===0 && <p className="csv-errors">No valid records. Correct the CSV before creating the exam.</p>}</div>}</div>}
      {tpl === 'gate' && <p className="mut">Uses the built-in 45-day plan (2 Dec 2026 to 15 Jan 2027) with the full GATE syllabus and weightage.</p>}
      {!first && <label className="mut" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" style={{ width: 18 }} checked={primary} onChange={(e) => setPrimary(e.target.checked)} />Make this my primary exam</label>}
      {err && <div style={{ color: '#ff4d6d', fontWeight: 600, margin: '8px 0' }}>{err}</div>}
      <button className="btn" disabled={busy} style={{ background: 'linear-gradient(135deg,#7c5cff,#ff6b9d)', width: '100%', marginTop: 12 }}>{busy ? 'Creating…' : 'Create dashboard'}</button>
    </form></div>
  );
}
