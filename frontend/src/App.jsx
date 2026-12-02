import { useCallback, useEffect, useReducer, useState } from 'react';
import * as E from './engine.js';
import { req, tok, clearTok } from './api.js';
import Auth from './Auth.jsx';
import { AddExam, ExamBar } from './Exams.jsx';

// React owns auth, the exam list and switching. engine.js renders the dashboard of the selected exam.
export default function App() {
  const [, force] = useReducer((n) => n + 1, 0);
  const [token, setToken] = useState(tok());
  const [user, setUser] = useState(null);
  const [exams, setExams] = useState(null);
  const [curId, setCurId] = useState(null);
  const [adding, setAdding] = useState(false);
  const logout = useCallback(() => { clearTok(); setToken(''); setUser(null); setExams(null); setCurId(null); setAdding(false); }, []);
  useEffect(() => { window.addEventListener('mt-logout', logout); return () => window.removeEventListener('mt-logout', logout); }, [logout]);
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
      <ExamBar exams={exams || []} curId={curId} user={user} onPick={setCurId} onAdd={() => setAdding(true)} onChange={refresh} onLogout={logout} />
      {adding && <AddExam first={!exams || !exams.some((x) => !x.archived)} onClose={() => setAdding(false)} onCreated={async (id) => { setAdding(false); await refresh(id); }} />}
      {cur && <><div id="app" dangerouslySetInnerHTML={{ __html: E.appHtml() }} /><div dangerouslySetInnerHTML={{ __html: E.modalHtml() }} /></>}
    </>
  );
}
