import { useCallback, useEffect, useMemo, useState } from 'react';
import { req } from './api.js';

const localTime = () => { const d=new Date(); return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`; };
const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};
const initialForm = () => ({ topic:'', subject:'', description:'', priority:'Medium', estimatedHours:'2', reason:'', topicId:'' });
const priorityRank = { High:0, Medium:1, Low:2 };
const fmtDate = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}) : '—';

export default function Backlog({ examId, onOpenSyllabus, focusItemId, onDataChange }) {
  const [data,setData] = useState({items:[],tasks:[],calendarEvents:[],snapshots:[],topics:[]});
  const [form,setForm] = useState(initialForm);
  const [editing,setEditing] = useState(null);
  const [schedule,setSchedule] = useState(null);
  const [detail,setDetail] = useState(null);
  const [recordDetail,setRecordDetail] = useState(null);
  const [filters,setFilters] = useState({subject:'',priority:'',status:'',date:'',scheduled:'all'});
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setData(await req(`/exams/${examId}/backlog?today=${localDate()}`)); await onDataChange?.(); }
    catch(e) { setError(e.message || 'Could not load backlog.'); }
    finally { setLoading(false); }
  },[examId,onDataChange]);
  useEffect(()=>{load();},[load]);
  useEffect(()=>{if(focusItemId&&data.items.length){const found=data.items.find(x=>x.id===focusItemId);if(found)setDetail(found);}},[focusItemId,data.items]);

  const topicsById = useMemo(()=>new Map(data.topics.map(t=>[t.id,t])),[data.topics]);
  const activeTasks = data.tasks.filter(t=>t.status==='Scheduled');
  const stats = useMemo(()=>({
    pending:data.items.filter(x=>['Pending','Recovery Required'].includes(x.status)).length,
    high:data.items.filter(x=>x.priority==='High' && !['Completed','Archived'].includes(x.status)).length,
    scheduled:data.items.filter(x=>x.status==='Scheduled').length,
    missed:data.items.filter(x=>x.status==='Recovery Required').length,
    completed:data.items.filter(x=>x.status==='Completed').length
  }),[data.items]);
  const weeklySnapshots = useMemo(()=>{
    const groups=new Map();
    data.snapshots.forEach(s=>{
      const d=new Date(`${s.date}T12:00:00`);d.setDate(d.getDate()-((d.getDay()+6)%7));
      const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      const g=groups.get(key)||{week:key,scheduled:0,completed:0,missed:0,planned:0,actual:0,added:0,recovered:0};
      g.scheduled+=s.tasksScheduled||0;g.completed+=s.tasksCompleted||0;g.missed+=s.tasksMissed||0;
      g.planned+=s.studyHoursPlanned||0;g.actual+=s.studyHoursActual||0;g.added+=s.backlogAdded||0;g.recovered+=s.backlogRecovered||0;
      groups.set(key,g);
    });
    return [...groups.values()].sort((a,b)=>b.week.localeCompare(a.week));
  },[data.snapshots]);
  const filtered = useMemo(()=>data.items.filter(item=>
    (!filters.subject||item.subject===filters.subject) &&
    (!filters.priority||item.priority===filters.priority) &&
    (!filters.status||item.status===filters.status) &&
    (filters.scheduled==='all'||(filters.scheduled==='yes'?item.status==='Scheduled':item.status!=='Scheduled')) &&
    (!filters.date||item.attempts?.some(a=>a.scheduledDate===filters.date))
  ).sort((a,b)=>priorityRank[a.priority]-priorityRank[b.priority] || new Date(a.createdAt)-new Date(b.createdAt)),[data.items,filters]);

  const setField = (key,value) => setForm(f=>({...f,[key]:value}));
  const resetForm = () => {setForm(initialForm());setEditing(null);};
  const saveItem = async e => {
    e.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      if(editing) await req(`/exams/${examId}/backlog/${editing}`,'PATCH',{action:'edit',...form,estimatedHours:Number(form.estimatedHours),topicId:form.topicId||null});
      else await req(`/exams/${examId}/backlog`,'POST',{...form,estimatedHours:Number(form.estimatedHours),topicId:form.topicId||null,localDate:localDate()});
      resetForm(); setNotice(editing?'Backlog item updated.':'Topic added to backlog.'); await load();
    } catch(e) {setError(e.message);}
    finally {setBusy(false);}
  };
  const editItem = item => {
    setEditing(item.id);
    setForm({topic:item.topic,subject:item.subject,description:item.description||'',priority:item.priority,estimatedHours:String(item.estimatedHours),reason:item.reason||'',topicId:item.topicId||''});
    window.scrollTo({top:0,behavior:'smooth'});
  };
  const startSchedule = item => setSchedule({item,date:localDate(),startTime:'18:00',durationHours:String(item.estimatedHours||2),notes:'',completesSyllabusTopic:false});
  const recommendations = useMemo(()=>{
    const today=localDate(),out=[];
    for(let n=0;n<7;n++){
      const d=new Date(`${today}T12:00:00`);d.setDate(d.getDate()+n);
      const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      const hours=activeTasks.filter(t=>t.scheduledDate===key).reduce((s,t)=>s+Number(t.estimatedHours||0),0);
      if(hours<5)out.push({date:key,hours,remaining:5-hours});
    }
    return out;
  },[activeTasks]);
  const confirmSchedule = async e => {
    e.preventDefault();
    if(!schedule)return;
    if(!window.confirm(`Schedule “${schedule.item.topic}” on ${fmtDate(schedule.date)} at ${schedule.startTime} for ${schedule.durationHours} hour(s)?`))return;
    setBusy(true);setError('');setNotice('');
    try {
      await req(`/exams/${examId}/backlog/${schedule.item.id}/schedule`,'POST',{
        date:schedule.date,startTime:schedule.startTime,durationHours:Number(schedule.durationHours),
        notes:schedule.notes,completesSyllabusTopic:schedule.completesSyllabusTopic,today:localDate(),localTime:localTime()
      });
      setSchedule(null);setNotice('Study task and calendar entry saved.');await load();
    } catch(e){setError(e.message);}
    finally{setBusy(false);}
  };
  const complete = async item => {
    const actual=window.prompt('Actual study hours completed?',String(item.estimatedHours||1));
    if(actual===null)return;
    setBusy(true);setError('');
    try {await req(`/exams/${examId}/backlog/${item.id}/complete`,'POST',{actualHours:actual.trim()===''?NaN:Number(actual),today:localDate()});setNotice('Task completed and progress updated.');await load();}
    catch(e){setError(e.message);}
    finally{setBusy(false);}
  };
  const archive = async item => {
    if(!window.confirm(`Archive “${item.topic}”?`))return;
    setBusy(true);try{await req(`/exams/${examId}/backlog/${item.id}`,'PATCH',{action:'archive'});await load();}
    catch(e){setError(e.message);}finally{setBusy(false);}
  };
  const showHistory = item => setDetail(item);
  const openTask = async taskId => {try{setRecordDetail(await req(`/exams/${examId}/tasks/${taskId}`));}catch(e){setError(e.message);}};
  const openCalendarEvent = async eventId => {try{setRecordDetail(await req(`/exams/${examId}/calendar/${eventId}`));}catch(e){setError(e.message);}};

  return <section className="backlog-workspace">
    <div className="backlog-title"><div><span className="eyebrow">STUDY RECOVERY CENTRE</span><h1>Backlog & Smart Schedule</h1><p>Turn unfinished topics into trackable study sessions without losing their history.</p></div><button className="backlog-refresh" onClick={load}>↻ Refresh</button></div>
    {error&&<div className="backlog-alert error" role="alert">{error}</div>}
    {notice&&<div className="backlog-alert success" role="status">{notice}</div>}
    <div className="backlog-stats">
      {[['Pending backlog',stats.pending,'Topics waiting for a plan'],['High priority',stats.high,'Needs attention first'],['Scheduled',stats.scheduled,'Active study sessions'],['Missed / recovery',stats.missed,'Needs rescheduling'],['Completed',stats.completed,'Recovered topics']].map(([label,value,sub])=><article className="backlog-stat" key={label}><span>{label}</span><strong>{value}</strong><small>{sub}</small></article>)}
    </div>

    <div className="backlog-panel backlog-weekly">
      <div className="backlog-list-head"><div><span className="eyebrow">HISTORICAL STUDY ACTIVITY</span><h2>Weekly recovery overview</h2></div></div>
      {weeklySnapshots.length?<div className="backlog-week-grid">{weeklySnapshots.slice(0,6).map(w=><article key={w.week}><b>Week of {fmtDate(w.week)}</b><strong>{w.completed} completed · {w.missed} missed</strong><span>{w.scheduled} scheduled · {w.added} added · {w.recovered} recovered</span><small>{w.planned.toFixed(1)}h planned · {w.actual.toFixed(1)}h actual</small></article>)}</div>:<p className="empty-state">Weekly summaries will appear as backlog activity is recorded.</p>}
    </div>

    <div className="backlog-columns">
      <form className="backlog-panel backlog-form" onSubmit={saveItem}>
        <div className="panel-heading"><div><span className="eyebrow">{editing?'UPDATE TOPIC':'CAPTURE A TOPIC'}</span><h2>{editing?'Edit backlog item':'Add to backlog'}</h2></div></div>
        <label>Topic name<input required maxLength="240" value={form.topic} onChange={e=>setField('topic',e.target.value)} placeholder="e.g. SQL joins and nested queries"/></label>
        <label>Subject<input required maxLength="100" list="backlog-subjects" value={form.subject} onChange={e=>setField('subject',e.target.value)} placeholder="e.g. DBMS"/></label>
        <datalist id="backlog-subjects">{[...new Set(data.topics.map(t=>t.subject))].map(x=><option key={x} value={x}/>)}</datalist>
        <label>Link syllabus topic <select value={form.topicId} onChange={e=>{const topic=topicsById.get(e.target.value);setForm(f=>({...f,topicId:e.target.value,...(topic?{topic:topic.name,subject:topic.subject}:{})}));}}>
          <option value="">No linked topic / custom backlog</option>{data.topics.map(t=><option key={t.id} value={t.id}>{t.subject} — {t.name}{t.completed?' (completed)':''}</option>)}
        </select></label>
        <label>Description (optional)<textarea rows="2" maxLength="1000" value={form.description} onChange={e=>setField('description',e.target.value)} placeholder="What exactly needs work?"/></label>
        <div className="backlog-form-grid">
          <label>Priority<select value={form.priority} onChange={e=>setField('priority',e.target.value)}><option>High</option><option>Medium</option><option>Low</option></select></label>
          <label>Estimated hours<input type="number" min="0.25" max="24" step="0.25" required value={form.estimatedHours} onChange={e=>setField('estimatedHours',e.target.value)}/></label>
        </div>
        <label>Reason for adding<textarea rows="2" maxLength="500" value={form.reason} onChange={e=>setField('reason',e.target.value)} placeholder="Missed a class, weak area, incomplete practice…"/></label>
        <div className="backlog-form-actions"><button className="backlog-primary" disabled={busy}>{busy?'Saving…':editing?'Save changes':'Add topic'}</button>{editing&&<button type="button" className="backlog-secondary" onClick={resetForm}>Cancel</button>}</div>
      </form>

      <div className="backlog-panel recommendations">
        <span className="eyebrow">SMART SCHEDULING</span><h2>Suggested available days</h2><p>Recommendations use active backlog sessions and a soft planning limit of five hours per day. You can still choose any valid future date.</p>
        {recommendations.length?<div className="recommendation-list">{recommendations.slice(0,5).map(d=><button key={d.date} onClick={()=>{const item=data.items.filter(x=>['Pending','Recovery Required'].includes(x.status)).sort((a,b)=>priorityRank[a.priority]-priorityRank[b.priority])[0];if(item)setSchedule({item,date:d.date,startTime:'18:00',durationHours:String(item.estimatedHours||2),notes:'Suggested available slot',completesSyllabusTopic:false});}}><span><b>{fmtDate(d.date)}</b><small>{d.hours.toFixed(1)}h planned · {d.remaining.toFixed(1)}h estimated capacity</small></span><span>Use date →</span></button>)}</div>:<p className="empty-state">No suggested days available in the next week. Try a later date manually.</p>}
        <div className="recommendation-tip">Priority order: High → Medium → Low. Recovery-required items stay visible until rescheduled or archived.</div>
      </div>
    </div>

    <div className="backlog-panel backlog-list-panel">
      <div className="backlog-list-head"><div><span className="eyebrow">YOUR STUDY QUEUE</span><h2>Backlog topics</h2></div><span className="backlog-count">{filtered.length} items</span></div>
      <div className="backlog-filters">
        <select value={filters.subject} onChange={e=>setFilters(f=>({...f,subject:e.target.value}))}><option value="">All subjects</option>{[...new Set(data.items.map(x=>x.subject))].map(x=><option key={x}>{x}</option>)}</select>
        <select value={filters.priority} onChange={e=>setFilters(f=>({...f,priority:e.target.value}))}><option value="">All priorities</option><option>High</option><option>Medium</option><option>Low</option></select>
        <select value={filters.status} onChange={e=>setFilters(f=>({...f,status:e.target.value}))}><option value="">All statuses</option>{['Pending','Scheduled','Recovery Required','Completed','Archived'].map(x=><option key={x}>{x}</option>)}</select>
        <select value={filters.scheduled} onChange={e=>setFilters(f=>({...f,scheduled:e.target.value}))}><option value="all">Scheduled + unscheduled</option><option value="yes">Scheduled only</option><option value="no">Unscheduled / other</option></select>
        <input aria-label="Filter by scheduled date" type="date" value={filters.date} onChange={e=>setFilters(f=>({...f,date:e.target.value}))}/>
      </div>
      {loading?<p className="empty-state">Loading your exam backlog…</p>:filtered.length===0?<p className="empty-state">No matching backlog items. Add a topic above to get started.</p>:<div className="backlog-card-grid">{filtered.map(item=>{
        const active=item.attempts?.find(a=>a.id===item.activeAttemptId&&a.status==='Scheduled');
        const linked=topicsById.get(item.topicId);
        return <article className="backlog-topic-card" key={item.id}>
          <div className="topic-card-top"><span className={`priority priority-${item.priority.toLowerCase()}`}>{item.priority} priority</span><span className={`status status-${item.status.toLowerCase().replaceAll(' ','-')}`}>{item.status}</span></div>
          <h3>{item.topic}</h3><p className="topic-subject">{item.subject} · {item.estimatedHours}h estimated</p>
          {item.description&&<p className="topic-description">{item.description}</p>}
          {item.topicId&&<div className="syllabus-link"><span>{linked?.completed?'✓ Syllabus completed':'↗ Linked syllabus topic'}{linked?` · ${linked.subject}`:''}</span><button onClick={()=>onOpenSyllabus(item.topicId)}>Open syllabus</button></div>}
          {active&&<div className="active-schedule"><b>Scheduled</b><span>{fmtDate(active.scheduledDate)} · {active.startTime} · {active.estimatedHours}h</span></div>}
          {item.status==='Recovery Required'&&<div className="recovery-note">Last attempt missed. Your original calendar and task history are retained.</div>}
          <div className="topic-card-actions">
            {item.status!=='Completed'&&item.status!=='Archived'&&<button className="backlog-primary small" onClick={()=>startSchedule(item)}>{active?'Update schedule':'Schedule'}</button>}
            {active&&<button className="backlog-secondary small" onClick={()=>complete(item)}>Complete</button>}
            <button className="backlog-secondary small" onClick={()=>editItem(item)}>Edit</button>
            <button className="backlog-secondary small" onClick={()=>showHistory(item)}>History</button>
            {item.status!=='Archived'&&<button className="backlog-quiet small" onClick={()=>archive(item)}>Archive</button>}
          </div>
        </article>;
      })}</div>}
    </div>

    {schedule&&<div className="backlog-modal-backdrop" role="presentation"><form className="backlog-modal" onSubmit={confirmSchedule}>
      <div className="modal-heading"><div><span className="eyebrow">SCHEDULE STUDY SESSION</span><h2>{schedule.item.topic}</h2><p>{schedule.item.subject} · {schedule.item.priority} priority</p></div><button type="button" onClick={()=>setSchedule(null)} aria-label="Close">×</button></div>
      <label>Date<input type="date" required min={localDate()} value={schedule.date} onChange={e=>setSchedule(s=>({...s,date:e.target.value}))}/></label>
      <div className="backlog-form-grid"><label>Start time<input type="time" required value={schedule.startTime} onChange={e=>setSchedule(s=>({...s,startTime:e.target.value}))}/></label><label>Duration (hours)<input type="number" min="0.25" max="12" step="0.25" required value={schedule.durationHours} onChange={e=>setSchedule(s=>({...s,durationHours:e.target.value}))}/></label></div>
      <label>Optional notes<textarea rows="2" value={schedule.notes} onChange={e=>setSchedule(s=>({...s,notes:e.target.value}))}/></label>
      {schedule.item.topicId&&<label className="completion-option"><input type="checkbox" checked={schedule.completesSyllabusTopic} onChange={e=>setSchedule(s=>({...s,completesSyllabusTopic:e.target.checked}))}/> Completing this session means I have finished the linked syllabus topic</label>}
      <p className="modal-note">Repeated scheduling updates the active task. Rescheduling after a missed attempt creates a new attempt and preserves the old one.</p>
      <div className="backlog-form-actions"><button className="backlog-primary" disabled={busy}>Confirm schedule</button><button type="button" className="backlog-secondary" onClick={()=>setSchedule(null)}>Cancel</button></div>
    </form></div>}

    {detail&&<div className="backlog-modal-backdrop" role="presentation"><div className="backlog-modal history-modal">
      <div className="modal-heading"><div><span className="eyebrow">BACKLOG HISTORY</span><h2>{detail.topic}</h2></div><button onClick={()=>setDetail(null)} aria-label="Close">×</button></div>
      <p>Added {new Date(detail.createdAt).toLocaleString()}</p>
      {detail.attempts?.length?<ol className="attempt-history">{detail.attempts.map(a=><li key={a.id}><b>{a.status}</b><span>{fmtDate(a.scheduledDate)} · {a.startTime} · {a.estimatedHours}h</span>{a.missedAt&&<small>Missed: {new Date(a.missedAt).toLocaleString()}</small>}{a.completedAt&&<small>Completed: {new Date(a.completedAt).toLocaleString()}</small>}</li>)}</ol>:<p className="empty-state">No scheduling attempts yet.</p>}
      <div className="history-related"><b>Related tasks & calendar entries</b>{data.tasks.filter(t=>t.backlogId===detail.id).map(t=><div className="history-record" key={t.id}><span>{t.title} · {t.status} · {fmtDate(t.scheduledDate)}</span><button onClick={()=>openTask(t.id)}>Open task</button>{data.calendarEvents.filter(ev=>ev.taskId===t.id).map(ev=><button key={ev.id} onClick={()=>openCalendarEvent(ev.id)}>Calendar event</button>)}</div>)}</div>
      <button className="backlog-secondary" onClick={()=>setDetail(null)}>Close</button>
    </div></div>}
    {recordDetail&&<div className="backlog-modal-backdrop"><div className="backlog-modal"><div className="modal-heading"><div><span className="eyebrow">LINKED RECORD</span><h2>{recordDetail.task?.title||recordDetail.event?.title||'Study record'}</h2></div><button onClick={()=>setRecordDetail(null)} aria-label="Close">×</button></div><p>Status: <b>{recordDetail.task?.status||recordDetail.event?.status}</b></p><p>Date: {fmtDate(recordDetail.task?.scheduledDate||recordDetail.event?.date)} · {recordDetail.task?.startTime||recordDetail.event?.startTime||''}</p><p>Estimated duration: {recordDetail.task?.estimatedHours||recordDetail.event?.durationHours||0}h</p><p>Backlog topic: {recordDetail.item?.topic||'—'}</p><button className="backlog-secondary" onClick={()=>setRecordDetail(null)}>Close</button></div></div>}
  </section>;
}
