import { createPortal } from 'react-dom';
import { useCallback, useEffect, useMemo, useState } from 'react';
import * as E from './engine.js';

const BellIcon = ({size=21}) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/><path d="M10 21h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>;
const Icon = ({type}) => {
  const paths={mock:<><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4m8-4v4M3 9h18M8 13h3m-3 4h7"/></>,task:<><path d="m5 12 4 4L19 6"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/></>,time:<><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,day:<><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4"/><circle cx="12" cy="12" r="4"/></>};
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[type]||paths.task}</svg>;
};
const storeKey=(userId,examId)=>`examtracker-notifications:${userId||'user'}:${examId||'exam'}`;
const dayKey=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const formatDate=(value)=>{if(!value)return '';const [y,m,d]=value.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'});};

export default function Notifications({examId,userId}) {
  const [open,setOpen]=useState(false);
  const [items,setItems]=useState([]);
  const [snapshot,setSnapshot]=useState(null);
  const [permission,setPermission]=useState(typeof Notification==='undefined'?'unsupported':Notification.permission);
  const key=useMemo(()=>storeKey(userId,examId),[userId,examId]);
  const persist=useCallback((next)=>{setItems(next);try{localStorage.setItem(key,JSON.stringify(next.slice(0,60)));}catch{}},[key]);
  const addNotification=useCallback((item)=>{
    setItems(previous=>{
      if(previous.some(x=>x.id===item.id))return previous;
      const next=[{...item,createdAt:Date.now(),read:false},...previous].slice(0,60);
      try{localStorage.setItem(key,JSON.stringify(next));}catch{}
      if(typeof Notification!=='undefined'&&Notification.permission==='granted'){
        try{new Notification(item.title,{body:item.body,tag:item.id,icon:'/icon-192.png'});}catch{}
      }
      return next;
    });
  },[key]);
  useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem(key)||'[]');setItems(Array.isArray(saved)?saved:[]);}catch{setItems([])}},[key]);
  const check=useCallback(()=>{
    const data=E.getNotificationSnapshot();
    if(!data||data.examId!==examId)return;
    setSnapshot(data);
    const today=dayKey(),now=new Date();
    // Two-day and same-day mock test reminders. The stable IDs prevent duplicates.
    data.mocks.forEach(mock=>{
      const target=new Date(`${mock.date}T00:00:00`),todayDate=new Date(`${today}T00:00:00`);
      const days=Math.round((target-todayDate)/86400000);
      if(days===2)addNotification({id:`mock-2d-${examId}-${mock.date}`,type:'mock',tone:'violet',title:'Mock test in two days',body:`${mock.name} is scheduled for ${formatDate(mock.date)}. Review your syllabus and plan your preparation.`});
      if(days===1)addNotification({id:`mock-1d-${examId}-${mock.date}`,type:'mock',tone:'pink',title:'Mock test tomorrow — be prepared!',body:`${mock.name} is tomorrow (${formatDate(mock.date)}). Revise key topics, check your test setup and get enough rest.`});
      if(days===0)addNotification({id:`mock-today-${examId}-${mock.date}`,type:'mock',tone:'pink',title:'Mock test today — be prepared!',body:`${mock.name} is scheduled for today. Keep your essentials ready and give it your best.`});
    });
    // End-of-day nudge: 8 PM local time, only while tasks remain.
    if(data.pending>0&&now.getHours()>=20){
      addNotification({id:`day-end-${examId}-${today}`,type:'day',tone:'orange',title:'Your study day is nearly over',body:`${data.pending} of ${data.total} tasks are still pending. ${data.completed} completed — finish what you can before the day ends.`});
    }
    // A reminder is issued at most once every four hours while there are pending tasks.
    if(data.pending>0){
      const reminderKey=`${key}:last-task-reminder`,last=Number(localStorage.getItem(reminderKey)||0);
      if(!last||Date.now()-last>=4*60*60*1000){
        addNotification({id:`tasks-${examId}-${today}-${Math.floor(Date.now()/(4*60*60*1000))}`,type:'task',tone:'blue',title:'A quick study progress check',body:`${data.pending} tasks remain today. You have completed ${data.completed} of ${data.total}. Pick the next pending task and keep moving.`});
        try{localStorage.setItem(reminderKey,String(Date.now()));}catch{}
      }
    }
  },[addNotification,examId,key]);
  useEffect(()=>{check();const timer=window.setInterval(check,60*1000);return()=>window.clearInterval(timer);},[check]);
  useEffect(()=>{const openPanel=()=>setOpen(true);window.addEventListener('mt-open-notifications',openPanel);return()=>window.removeEventListener('mt-open-notifications',openPanel);},[]);
  useEffect(()=>{const refresh=()=>{if(document.visibilityState==='visible')check()};document.addEventListener('visibilitychange',refresh);return()=>document.removeEventListener('visibilitychange',refresh)},[check]);
  const unread=items.filter(x=>!x.read).length;
  const markRead=(id)=>persist(items.map(x=>x.id===id?{...x,read:true}:x));
  const markAll=()=>persist(items.map(x=>({...x,read:true})));
  const clearAll=()=>persist([]);
  const enableBrowser=async()=>{if(typeof Notification==='undefined')return;try{const result=await Notification.requestPermission();setPermission(result);}catch{setPermission('denied')}};
  return <div className="notification-root">
    <button className="notification-bell" type="button" aria-label={`Notifications${unread?`, ${unread} unread`:''}`} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>
      <BellIcon/><span className="notification-bell-label">Notifications</span>{unread>0&&<span className="notification-count">{unread>99?'99+':unread}</span>}
      {unread>0&&<i className="notification-red-dot"/>}
    </button>
    {open&&createPortal(<>
      <button className="notification-dismiss-layer" aria-label="Close notifications" onClick={()=>setOpen(false)}/>
      <section className="notification-panel" role="dialog" aria-label="Notifications">
        <header className="notification-panel-head"><div><span className="notification-eyebrow">YOUR STUDY ASSISTANT</span><h3>Notifications <span>{unread}</span></h3><p>{snapshot?`${snapshot.completed}/${snapshot.total} tasks completed today`:'Study reminders and exam alerts'}</p></div><button type="button" className="notification-close" onClick={()=>setOpen(false)} aria-label="Close">×</button></header>
        {permission==='default'&&<div className="notification-permission"><span>🔔</span><div><b>Get browser alerts</b><small>Allow notifications to see reminders while ExamTracker is open.</small></div><button onClick={enableBrowser}>Enable</button></div>}
        {permission==='denied'&&<p className="notification-permission-note">Browser alerts are blocked. You can still see reminders here while ExamTracker is open.</p>}
        <div className="notification-list-head"><b>Recent activity</b><div>{unread>0&&<button onClick={markAll}>Mark all read</button>}{items.length>0&&<button onClick={clearAll}>Clear</button>}</div></div>
        <div className="notification-list">
          {items.length?items.map(item=><button type="button" className={`notification-item ${item.read?'is-read':''}`} key={item.id} onClick={()=>markRead(item.id)}><span className={`notification-item-icon ${item.tone}`}><Icon type={item.type}/></span><span className="notification-item-copy"><b>{item.title}</b><small>{item.body}</small><time>{new Date(item.createdAt).toLocaleString(undefined,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}</time></span>{!item.read&&<i className="notification-unread-dot"/>}</button>):<div className="notification-empty"><span>✨</span><b>You're all caught up</b><small>Mock reminders and study nudges will appear here automatically.</small></div>}
        </div>
        <footer className="notification-footer">Reminders are based on your current exam plan and pending daily tasks.</footer>
      </section>
    </>,document.body)}
  </div>;
}
