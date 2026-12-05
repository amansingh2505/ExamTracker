import { useCallback, useEffect, useReducer, useState } from 'react';
import * as E from './engine.js';
import { req, tok, clearTok } from './api.js';
import Auth from './Auth.jsx';
import { AddExam, ExamBar } from './Exams.jsx';
import Backlog from './Backlog.jsx';
import AdminApp from './Admin.jsx';

// Route the management console independently from the normal study application.
export default function App() {
  return window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/') ? <AdminApp /> : <UserApp />;
}

// React owns auth, the exam list and switching. engine.js renders the dashboard of the selected exam.
function UserApp() {
  const [, force] = useReducer((n) => n + 1, 0);
  const [token, setToken] = useState(tok());
  const [user, setUser] = useState(null);
  const [exams, setExams] = useState(null);
  const [curId, setCurId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [workspace, setWorkspace] = useState('dashboard');
  const logout = useCallback(() => { req('/me/logout','POST').catch(()=>{}); clearTok(); setToken(''); setUser(null); setExams(null); setCurId(null); setAdding(false); setWorkspace('dashboard'); }, []);
  const [focusBacklogId,setFocusBacklogId] = useState(null);
  useEffect(() => {
    const openBacklog = (event) => { setFocusBacklogId(event.detail?.itemId || null); setWorkspace('backlog'); };
    const addExam = () => setAdding(true);
    const exportData = () => { setWorkspace('dashboard'); window.setTimeout(() => E.openExport(), 0); };
    window.addEventListener('mt-logout', logout);
    window.addEventListener('mt-open-backlog', openBacklog);
    window.addEventListener('mt-add-exam', addExam);
    window.addEventListener('mt-export-data', exportData);
    return () => { window.removeEventListener('mt-logout', logout); window.removeEventListener('mt-open-backlog', openBacklog); window.removeEventListener('mt-add-exam', addExam); window.removeEventListener('mt-export-data', exportData); };
  }, [logout]);
  const syncExamData = useCallback(() => new Promise(resolve => setTimeout(() => E.load().finally(resolve), 0)), []);
  const refresh = useCallback(async (pick) => {
    const l = await req('/exams'); setExams(l);
    const act = l.filter((x) => !x.archived);
    const c = act.find((x) => x._id === pick) || act.find((x) => x._id === curId) || act.find((x) => x.primary) || act[0];
    setCurId(c ? c._id : null); if (!c) setAdding(true);
  }, [curId]);
  useEffect(() => {
    if (!token) return;
    E.setAuth(token, logout); E.setRender(force);
    req('/me').then(setUser).catch(() => {}); refresh().catch(() => {});
    const t = setInterval(E.tick, 1000); return () => clearInterval(t);
  }, [token]);
  const cur = exams && exams.find((x) => x._id === curId);
  useEffect(() => { if (cur) E.openExam(cur._id, cur.name); }, [curId, cur && cur.name]);
  useEffect(() => { E.tick(); });
  if (!token) return <Auth onAuth={setToken} />;
  return (
    <>
      <ExamBar exams={exams || []} curId={curId} user={user} onPick={setCurId} onAdd={() => setAdding(true)} onChange={refresh} onLogout={logout} onUserUpdate={setUser} />
      {adding && <AddExam first={!exams || !exams.some((x) => !x.archived)} onClose={() => setAdding(false)} onCreated={async (id) => { setAdding(false); await refresh(id); }} />}
      {cur && <div className="workspace-switch">
        <button className={workspace==='dashboard'?'active':''} onClick={()=>setWorkspace('dashboard')}>Study dashboard</button>
        <button className={workspace==='backlog'?'active':''} onClick={()=>setWorkspace('backlog')}>Backlog &amp; smart schedule</button>
        {user?.role === 'ADMIN' && <a className="workspace-admin-link" href="/admin">Admin Dashboard <span aria-hidden="true">→</span></a>}
      </div>}
      {cur && workspace==='dashboard' && <><div id="app" dangerouslySetInnerHTML={{ __html: E.appHtml() }} /><div dangerouslySetInnerHTML={{ __html: E.modalHtml() }} /></>}
      {cur && workspace==='backlog' && <Backlog key={cur._id} examId={cur._id} focusItemId={focusBacklogId} onDataChange={syncExamData} onOpenSyllabus={(topicId)=>{setWorkspace('dashboard');setTimeout(()=>E.openSyllabusTopic(topicId),0);}} />}
    </>
  );
}
