
const $=s=>document.querySelector(s),MO=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const dt=i=>new Date(START.getFullYear(),START.getMonth(),START.getDate()+i),ds=i=>dt(i).getDate()+' '+MO[dt(i).getMonth()],wd=i=>WD[dt(i).getDay()],isSun=i=>!!(DAYS[i]&&DAYS[i].mock);
const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
import {D,WN as WN0,WC as WC0,WK as WK0,wk as wk0,SY,W} from './data.js';
let START,END,N=0,DAYS=[],MD=[],NW=1,PLname='',EXID='',EXNAME='',CUST=false,WN=[],WK=[],WC=[];
const wk=i=>DAYS[i].w;
function setPlan(p){CUST=!!p;
if(!p){START=new Date(2026,11,2);DAYS=D.map((x,i)=>({m:x||['',''],mock:!x,w:wk0(i)}));WN=WN0;WK=WK0;WC=WC0;PLname=EXNAME||'GATE CSE 2027'}
else{const [y,m,d]=p.start.split('-').map(Number);START=new Date(y,m-1,d);PLname=EXNAME||p.name||'My Study Plan';
DAYS=p.days.map((x,i)=>({m:[x.m,x.x],mock:!!x.k,w:Math.floor(i/7),gen:!(x.t&&x.t.length),tasks:x.t&&x.t.length?x.t:(x.k?['Full-length mock','Mock analysis','Error notebook']:['Main topic','Practice questions / PYQs','Maths / second subject','Revision','Update error notebook'])}))}
N=DAYS.length;END=new Date(START.getFullYear(),START.getMonth(),START.getDate()+N-1,23,59,59);if(p&&p.exam){const q=p.exam.split('-').map(Number);END=new Date(q[0],q[1]-1,q[2],23,59,59)}
MD=DAYS.map((x,i)=>x.mock?i:-1).filter(i=>i>=0);NW=Math.max(...DAYS.map(x=>x.w))+1;
if(p){WN=Array.from({length:NW},(_,k)=>'Week '+(k+1));WK=WN.map(()=>'');WC=Array.from({length:NW},(_,k)=>WC0[k%7])}}
setPlan(null);
const FM=['January','February','March','April','May','June','July','August','September','October','November','December'];
const MC=()=>Math.max(MD.length,...Object.keys(S.m).map(k=>+k+1)),mn=i=>MD.indexOf(i)+1,mdate=n=>n<MD.length?ds(MD[n]):((S.m[n]&&S.m[n].date)||'Extra mock');
const wkMock=w=>{const n=MD.findIndex(i=>wk(i)==w),m=S.m[n];return n>=0&&m&&m.s?'Mock #'+(n+1)+' score: <b>'+m.s+'/'+(m.t||100)+'</b>':'<span class="mut">No mock score logged for this week</span>'};
function months(){let s='',y=START.getFullYear(),m=START.getMonth();const z=END.getFullYear()*12+END.getMonth();while(y*12+m<=z){s+=month(y,m,FM[m]);m++;if(m>11){m=0;y++}}return s}
// ---- CSV helpers
function parseCSV(t){const rows=[];let r=[],c='',q=false;t=t.replace(/^\uFEFF/,'');for(let i=0;i<t.length;i++){const ch=t[i];if(q){if(ch=='"'){if(t[i+1]=='"'){c+='"';i++}else q=false}else c+=ch}else if(ch=='"')q=true;else if(ch==','){r.push(c);c=''}else if(ch=='\n'||ch=='\r'){if(ch=='\r'&&t[i+1]=='\n')i++;r.push(c);c='';if(r.some(x=>x.trim()))rows.push(r);r=[]}else c+=ch}r.push(c);if(r.some(x=>x.trim()))rows.push(r);return rows}
const csvOut=rows=>rows.map(r=>r.map(x=>{x=String(x==null?'':x);return /[",\n]/.test(x)?'"'+x.replace(/"/g,'""')+'"':x}).join(',')).join('\n');
function pdate(s){s=(s||'').trim();let m;if(m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))return new Date(+m[1],m[2]-1,+m[3]);if(m=s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/))return new Date(+m[3],m[2]-1,+m[1]);return null}
const hix=h=>(...k)=>h.findIndex(x=>k.some(y=>x.includes(y)));
const p2=n=>String(n).padStart(2,'0'),isod=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()),iso=i=>isod(dt(i));
const vdate=s=>{s=(s||'').trim();const a=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/),b=s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/),q=a?[+a[1],+a[2],+a[3]]:b?[+b[3],+b[2],+b[1]]:null;if(!q)return null;const t=new Date(q[0],q[1]-1,q[2]);return t.getFullYear()==q[0]&&t.getMonth()==q[1]-1&&t.getDate()==q[2]?t:null};
const UH='record_type,date,subject,topic,subtopic,tasks,plan_type,min_marks,max_marks,mock_name,score,total_marks,attempted,wrong,weak_subject,time_issue,corrections,priority,notes'.split(','),uRow=o=>UH.map(h=>o[h]==null?'':o[h]);
const PAL=WC0,NZ=(a,b)=>String(a||'').toLowerCase()==String(b||'').toLowerCase();
const CATS=[['planner','Study planner'],['syllabus','Syllabus'],['weightage','Weightage'],['mocks','Mock tests']];
let IM=null,PM=null, SYLM=false, SYSEL=null, SYEDIT=null, SYID=0;
// Built-in syllabus and weightage are defaults only for the built-in GATE template (plan === null).
const newTopicId=()=>`topic-${Date.now().toString(36)}-${(++SYID).toString(36)}`;
const ensureTopicIds=st=>{if(!Array.isArray(st.sy))return;const used=new Set();st.sy.forEach((sub,si)=>{sub.topics=Array.isArray(sub.topics)?sub.topics:[];sub.topics.forEach((topic,ti)=>{let id=String(topic.id||'');if(!id||used.has(id)){id=newTopicId();topic.id=id}used.add(id);topic.d=!!topic.d;})})};
const sylList=(st=S)=>st.sy?st.sy:(!st.plan?SY.map((s,si)=>({name:s[0],color:s[1],topics:s[2].map((t,ti)=>({id:`gate-${si}-${ti}`,t,sub:'',pr:'',n:'',d:!!(st.s||{})[si+'-'+ti]}))})):[]);
const wgList=(st=S)=>st.wg?st.wg:(!st.plan?W.map(w=>({s:w[0],mn:w[1],mx:w[2],pr:'',n:'Approximate historical range (not official)',si:w[3],sch:w[4]})):[]);
const curDays=()=>DAYS.map((x,i)=>({m:x.mock&&!x.m[0]?'Full-length mock test':x.m[0],x:x.m[1],t:x.gen?[]:(x.tasks||T0(i)).slice(),k:x.mock}));
// ---- parsing: universal CSV + older planner / mock CSVs
function parseImport(text){const R0=parseCSV(text);if(!R0.length)throw new Error('The file is empty.');
const h=R0.shift().map(x=>x.trim().toLowerCase()),res={kind:'',planner:[],syllabus:[],weightage:[],mocks:[],errors:[],dups:0},seen=new Set();
const err=(i,m)=>res.errors.push('Row '+(i+2)+': '+m),once=k=>{if(seen.has(k)){res.dups++;return false}seen.add(k);return true},ix=n=>h.indexOf(n),g=(r,n)=>(ix(n)>=0?(r[ix(n)]||''):'').trim(),lc=s=>String(s).toLowerCase(),tasks=s=>s.split('|').map(x=>x.trim()).filter(Boolean);
if(ix('record_type')>=0){res.kind='Universal CSV';
R0.forEach((r,i)=>{const t=lc(g(r,'record_type'));
if(t=='planner'){const d=vdate(g(r,'date'));if(!d)return err(i,'planner row needs a valid date (DD/MM/YYYY or YYYY-MM-DD)');const sj=g(r,'subject'),tp=g(r,'topic'),sb=g(r,'subtopic'),tk=tasks(g(r,'tasks'));if(!sj&&!tp&&!tk.length)return err(i,'planner row needs a subject, topic or tasks');
const m=[sj,tp].filter(Boolean).join(': ')+(sb?' – '+sb:''),x=[g(r,'notes'),g(r,'priority')?'Priority: '+g(r,'priority'):''].filter(Boolean).join(' · ');if(once('p|'+d.getTime()+'|'+m+'|'+tk.join('|')))res.planner.push({d,m,x,t:tk,k:/mock|test/i.test(g(r,'plan_type'))})}
else if(t=='syllabus'){const sj=g(r,'subject'),tp=g(r,'topic');if(!sj||!tp)return err(i,'syllabus row needs a subject and a topic');if(once('s|'+lc(sj)+'|'+lc(tp)+'|'+lc(g(r,'subtopic'))))res.syllabus.push({s:sj,t:tp,sub:g(r,'subtopic'),pr:g(r,'priority'),n:g(r,'notes')})}
else if(t=='weightage'){const sj=g(r,'subject'),mn=parseFloat(g(r,'min_marks')),mx=parseFloat(g(r,'max_marks'));if(!sj)return err(i,'weightage row needs a subject');if(isNaN(mn)||isNaN(mx))return err(i,'weightage row needs numeric min_marks and max_marks');if(mn<0||mx<mn)return err(i,'max_marks must be at least min_marks');if(once('w|'+lc(sj)))res.weightage.push({s:sj,mn,mx,pr:g(r,'priority'),n:g(r,'notes')})}
else if(t=='mock'){const sc=parseFloat(g(r,'score')),tt=g(r,'total_marks')?parseFloat(g(r,'total_marks')):100,dv=g(r,'date'),dd2=dv?vdate(dv):null;if(isNaN(sc)||sc<0)return err(i,'mock row needs a numeric score');if(!(tt>0)||sc>tt)return err(i,'total_marks must be positive and not less than the score');if(dv&&!dd2)return err(i,'mock date is invalid (use DD/MM/YYYY or YYYY-MM-DD)');
const nm=g(r,'mock_name'),dstr=dd2?isod(dd2):'';if(once('m|'+dstr+'|'+lc(nm)+'|'+sc+'|'+tt))res.mocks.push({date:dstr,name:nm,s:sc,t:tt,a:g(r,'attempted'),w:g(r,'wrong'),sub:g(r,'weak_subject'),tm:g(r,'time_issue'),n:[g(r,'corrections'),g(r,'notes')].filter(Boolean).join(' | ')})}
else err(i,'unknown record_type "'+g(r,'record_type')+'" (use planner, syllabus, weightage or mock)')})}
else if(h.includes('score')){res.kind='Older mock CSV';const q=hix(h),f={date:q('date'),s:q('score'),a:q('attempt'),w:q('wrong'),sub:q('weak','subject'),tmv:q('time'),n:q('correction','note')},gg=(r,k)=>f[k]>=0?(r[f[k]]||'').trim():'';
R0.forEach((r,i)=>{const sc=parseFloat(gg(r,'s'));if(isNaN(sc)||sc<0)return err(i,'score must be a number');const dv=gg(r,'date'),d2=dv?vdate(dv):null;res.mocks.push({date:d2?isod(d2):dv,name:'',s:sc,t:100,a:gg(r,'a'),w:gg(r,'w'),sub:gg(r,'sub'),tm:gg(r,'tmv'),n:gg(r,'n')})})}
else if(h.some(x=>x.includes('date'))&&h.some(x=>/topic|main|subject/.test(x))){res.kind='Older planner CSV';const q=hix(h),a=q('date'),b=q('topic','main','subject'),c=q('math','second'),d=q('task'),k=q('type','mock');
R0.forEach((r,i)=>{const d2=vdate(r[a]);if(!d2)return err(i,'needs a valid date (DD/MM/YYYY or YYYY-MM-DD)');const m=(r[b]||'').trim(),tk=d>=0?tasks(r[d]||''):[];if(!m&&!tk.length)return err(i,'needs a topic or tasks');if(once('p|'+d2.getTime()+'|'+m+'|'+tk.join('|')))res.planner.push({d:d2,m,x:c>=0?(r[c]||'').trim():'',t:tk,k:k>=0&&/mock|test/i.test(r[k]||'')})})}
else throw new Error('Unrecognised CSV. Download the sample CSV to see the expected columns.');
return res}
// ---- applying to a state object (the open exam, or a brand-new exam's data)
function applyPlannerTo(st,rows,mode){const map=new Map();let skip=0;if(mode=='append'&&st===S)curDays().forEach((d,i)=>map.set(dt(i).getTime(),d));
rows.forEach(r=>{const k=r.d.getTime(),c=map.get(k);if(!c){map.set(k,{m:r.m,x:r.x,t:r.t.slice(),k:r.k});return}let ch=false;const gen=!c.m||/^(Free day|Study day)/.test(c.m);
if(r.m&&!c.m.includes(r.m)){c.m=gen?r.m:c.m+' + '+r.m;ch=true}if(r.x&&!(c.x||'').includes(r.x)){c.x=c.x?c.x+' · '+r.x:r.x;ch=true}r.t.forEach(t=>{if(!c.t.includes(t)){c.t.push(t);ch=true}});if(r.k&&!c.k){c.k=true;ch=true}if(!ch)skip++});
const ks=[...map.keys()].sort((a,b)=>a-b),s0=new Date(ks[0]),days=[];if((ks[ks.length-1]-ks[0])/864e5>=400)throw new Error('The planner dates span more than 400 days. Split the file into smaller plans.');
for(let t=new Date(s0);t.getTime()<=ks[ks.length-1];t=new Date(t.getFullYear(),t.getMonth(),t.getDate()+1))days.push(map.get(t.getTime())||{m:'Free day / self study',x:'',t:[],k:false});
const nd={};if(mode=='append'&&st===S){const sh=Math.round((START.getTime()-ks[0])/864e5);Object.keys(S.d).forEach(k=>{nd[+k+sh]=S.d[k]})}
st.d=nd;st.plan={start:s0.getFullYear()+'-'+(s0.getMonth()+1)+'-'+s0.getDate(),days,exam:(st.plan&&st.plan.exam)||''};return skip}
function applySylTo(st,rows,mode){const list=(mode=='append'?sylList(st):[]).map(s=>({...s,topics:s.topics.slice()}));let skip=0;
rows.forEach(r=>{let g=list.find(x=>NZ(x.name,r.s));if(!g){g={name:r.s,color:PAL[list.length%PAL.length],topics:[]};list.push(g)}if(g.topics.some(t=>NZ(t.t,r.t)&&NZ(t.sub,r.sub))){skip++;return}g.topics.push({id:newTopicId(),t:r.t,sub:r.sub,pr:r.pr,n:r.n,d:false})});st.sy=list;return skip}
function applyWgTo(st,rows,mode){const list=mode=='append'?wgList(st).slice():[];let skip=0;rows.forEach(r=>{if(list.some(x=>NZ(x.s,r.s))){skip++;return}list.push({s:r.s,mn:r.mn,mx:r.mx,pr:r.pr,n:r.n})});st.wg=list;return skip}
function applyMockTo(st,rows,mode){if(mode=='replace')st.m={};const key=m=>[m.date||'',String(m.name||'').toLowerCase(),+m.s,+(m.t||100)].join('|'),have=new Set(Object.values(st.m).filter(m=>m.s!==undefined&&m.s!=='').map(key));let skip=0;
const slot=()=>{let n=0;while(st.m[n]&&st.m[n].s!==undefined&&st.m[n].s!=='')n++;return n};rows.forEach(r=>{if(have.has(key(r))){skip++;return}st.m[slot()]={...r}});return skip}
function applyAll(st,res,md){const out=[];st.m=st.m||{};
if(res.planner.length){if(md.planner=='append'&&!CUST&&st===S){if(!st.sy)st.sy=sylList(st);if(!st.wg)st.wg=wgList(st)}const k=applyPlannerTo(st,res.planner,md.planner);out.push('Planner: '+(res.planner.length-k)+' record(s) saved'+(k?', '+k+' already existed':''))}
if(res.syllabus.length){const k=applySylTo(st,res.syllabus,md.syllabus);out.push('Syllabus: '+(res.syllabus.length-k)+' topic(s) saved'+(k?', '+k+' already existed':''))}
if(res.weightage.length){const k=applyWgTo(st,res.weightage,md.weightage);out.push('Weightage: '+(res.weightage.length-k)+' subject(s) saved'+(k?', '+k+' already existed':''))}
if(res.mocks.length){const k=applyMockTo(st,res.mocks,md.mocks);out.push('Mocks: '+(res.mocks.length-k)+' record(s) saved'+(k?', '+k+' already existed':''))}
return out.join('\n')}
const makeIM=res=>({res,modes:Object.fromEntries(CATS.map(c=>[c[0],res.kind.startsWith('Older')?'replace':'append']))});
const importModal=()=>{const r=IM.res,total=CATS.reduce((a,c)=>a+r[c[0]].length,0);return`<div id="modal"><div class="card"><div style="text-align:right"><button class="x" data-a="imc">✕</button></div><h2>Import preview</h2><div class="mut" style="margin-bottom:8px">Detected: ${r.kind}. Only the sections listed below will change.</div>
${CATS.filter(c=>r[c[0]].length).map(c=>`<div class="tb" style="--c:#7c5cff"><b>${c[1]}: ${r[c[0]].length} record(s)</b><div class="row" style="margin-top:6px"><button class="chip ${IM.modes[c[0]]=='append'?'on':''}" data-a="im" data-v="${c[0]}:append">Add to existing</button><button class="chip ${IM.modes[c[0]]=='replace'?'on':''}" data-a="im" data-v="${c[0]}:replace">Replace existing</button></div></div>`).join('')}
${r.dups?`<div class="mut">Duplicate rows inside the file skipped: ${r.dups}</div>`:''}${r.errors.length?`<div class="det" style="color:#d6336c"><b>${r.errors.length} row(s) skipped:</b><br>${r.errors.slice(0,8).map(esc).join('<br>')}${r.errors.length>8?'<br>…and '+(r.errors.length-8)+' more':''}</div>`:''}
${total?'':'<div class="det">No valid records found. Fix the rows above and import again.</div>'}<div class="row" style="margin-top:14px"><button class="btn" style="background:#8f8ab0" data-a="imc">Cancel</button>${total?'<button class="btn" style="background:#18c5a3" data-a="imok">Confirm import</button>':''}</div></div></div>`};
// ---- samples and exports (universal format)
const SAMPLE=()=>{const f=k=>{const n=new Date();return isod(new Date(n.getFullYear(),n.getMonth(),n.getDate()+k))},r=uRow;return csvOut([UH,
r({record_type:'planner',date:f(1),subject:'Mathematics',topic:'Algebra',subtopic:'Quadratic equations',tasks:'Read notes|Solve 20 problems|Revise formulas',plan_type:'study',priority:'high',notes:'Example row: replace with your own plan'}),
r({record_type:'planner',date:f(2),subject:'Physics',topic:'Kinematics',subtopic:'Projectile motion',tasks:'Watch lecture|Solve 15 problems',plan_type:'study',priority:'medium'}),
r({record_type:'planner',date:f(3),subject:'Computer Science',topic:'Arrays',tasks:'Two-pointer practice|Solve 5 coding problems|Revise concepts',plan_type:'study',priority:'high'}),
r({record_type:'planner',date:f(4),topic:'Full-length mock test',tasks:'Attempt mock|Analyse mistakes',plan_type:'mock'}),
r({record_type:'syllabus',subject:'Mathematics',topic:'Algebra',subtopic:'Quadratic equations',priority:'high'}),r({record_type:'syllabus',subject:'Mathematics',topic:'Algebra',subtopic:'Sequences and series',priority:'medium'}),r({record_type:'syllabus',subject:'Mathematics',topic:'Calculus',subtopic:'Limits',priority:'high'}),
r({record_type:'syllabus',subject:'Physics',topic:'Kinematics',subtopic:'Projectile motion',priority:'medium'}),r({record_type:'syllabus',subject:'Physics',topic:'Laws of motion',priority:'medium'}),r({record_type:'syllabus',subject:'Computer Science',topic:'Arrays',subtopic:'Two-pointer technique',priority:'high'}),
r({record_type:'weightage',subject:'Mathematics',min_marks:20,max_marks:30,priority:'high',notes:'Example estimate, not official'}),r({record_type:'weightage',subject:'Physics',min_marks:15,max_marks:25,priority:'medium',notes:'Example estimate, not official'}),r({record_type:'weightage',subject:'Computer Science',min_marks:10,max_marks:20,priority:'high',notes:'Example estimate, not official'}),
r({record_type:'mock',date:f(-14),mock_name:'Practice mock 1',score:48,total_marks:100,attempted:60,wrong:12,weak_subject:'Physics',time_issue:'Too slow in section 2',corrections:'Revise kinematics|Practise timed sets'}),
r({record_type:'mock',date:f(-7),mock_name:'Practice mock 2',score:36,total_marks:60,attempted:45,wrong:9,weak_subject:'Mathematics',time_issue:'Rushed the last 10 minutes',corrections:'Attempt easy questions first'})])};
function expRows(c){const o=[];
if(c=='plan')DAYS.forEach((x,i)=>o.push(uRow({record_type:'planner',date:iso(i),topic:x.mock&&!x.m[0]?'Full-length mock test':x.m[0],tasks:x.gen?'':(x.tasks||T0(i)).join('|'),plan_type:x.mock?'mock':'study',notes:x.m[1]})));
if(c=='syl')sylList().forEach(s=>s.topics.forEach(t=>o.push(uRow({record_type:'syllabus',subject:s.name,topic:t.t,subtopic:t.sub,priority:t.pr,notes:t.n}))));
if(c=='wt')wgList().forEach(w=>o.push(uRow({record_type:'weightage',subject:w.s,min_marks:w.mn,max_marks:w.mx,priority:w.pr,notes:w.n})));
if(c=='mock'){for(let n=0;n<MC();n++){const m=S.m[n];if(!m||m.s===undefined||m.s==='')continue;o.push(uRow({record_type:'mock',date:m.date||(n<MD.length?iso(MD[n]):''),mock_name:m.name,score:m.s,total_marks:m.t||100,attempted:m.a,wrong:m.w,weak_subject:m.sub,time_issue:m.tm,corrections:m.n}))}
(S.x||[]).forEach(m=>o.push(uRow({record_type:'mock',date:m.date,mock_name:m.name,score:m.s,total_marks:m.t,weak_subject:m.sub,notes:m.r})))}
return o}
const dlf=(n,t)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+t],{type:'text/csv'}));a.download=n;a.click()};
function dlAct(v){const N0={'sample-full':'ExamTracker_Complete_Template.csv','sample-blank':'ExamTracker_Blank_Template.csv','x-all':'examtracker-complete.csv','x-plan':'examtracker-planner.csv','x-syl':'examtracker-syllabus.csv','x-wt':'examtracker-weightage.csv','x-mock':'examtracker-mocks.csv'},C={'x-all':['plan','syl','wt','mock'],'x-plan':['plan'],'x-syl':['syl'],'x-wt':['wt'],'x-mock':['mock']};
dlf(N0[v],v=='sample-full'?SAMPLE():v=='sample-blank'?csvOut([UH]):csvOut([UH,...C[v].flatMap(expRows)]))}
const dataCard=()=>`<div class="card"><h3>Import study data</h3><div class="mut" style="margin-bottom:12px">One universal CSV can hold your planner, syllabus, weightage and mocks. Older planner and mock CSV files still import.</div>
<div class="row"><label class="btn" style="background:#7c5cff;cursor:pointer">⬆ Import Data<input type="file" accept=".csv" hidden data-f="data"></label><button class="btn" style="background:#2e9bff" data-a="pk" data-v="sam">⬇ Download Sample CSV</button></div>
<div class="row" style="margin-top:10px"><button class="btn" style="background:#ffb020" data-a="def">Use default GATE template</button></div></div>`;
const pickModal=()=>`<div id="modal" data-a="close"><div class="card"><div style="text-align:right"><button class="x" data-a="close">✕</button></div>${PM=='exp'?`<h2>Export data</h2><div class="mut" style="margin-bottom:10px">Only this exam’s data is exported.</div><div class="grid">
<button class="btn" style="background:#7c5cff" data-a="dl" data-v="x-all">Complete exam data (universal CSV)</button><button class="btn" style="background:#18c5a3" data-a="dl" data-v="x-plan">Planner records</button><button class="btn" style="background:#ff9f43" data-a="dl" data-v="x-syl">Syllabus records</button><button class="btn" style="background:#ff6b9d" data-a="dl" data-v="x-wt">Weightage records</button><button class="btn" style="background:#2e9bff" data-a="dl" data-v="x-mock">Mock records</button><button class="btn" style="background:#8f8ab0" data-a="exp">Full backup (JSON)</button></div>`:`<h2>Download sample CSV</h2><div class="mut" style="margin-bottom:10px">Opens in Excel or Google Sheets. Sample values are only examples.</div><div class="grid"><button class="btn" style="background:#7c5cff" data-a="dl" data-v="sample-full">Complete sample CSV (all four sections)</button><button class="btn" style="background:#8f8ab0" data-a="dl" data-v="sample-blank">Blank universal template</button></div>`}</div></div>`;
const onboard=()=>`<div id="modal"><div class="card"><h2>Welcome 👋</h2><p style="line-height:1.6">Do you already have a study plan? Import it as a CSV and the whole calendar fills in one go, or start with the default GATE CSE 2027 template.</p><label class="mut">Plan name<input id="pn" placeholder="e.g. JEE Main 2027 plan"></label><div class="row" style="margin:12px 0"><label class="btn" style="background:#7c5cff;cursor:pointer">⬆ Import my plan CSV<input type="file" accept=".csv" hidden data-f="plan"></label><button class="btn" style="background:#2e9bff" data-a="dl" data-v="plan-sample">⬇ Sample CSV</button></div><button class="btn" style="background:#18c5a3;width:100%" data-a="obd">Use the default GATE template</button></div></div>`;
let S={d:{},m:{},s:{},b:[],x:[]};
const API=import.meta.env.VITE_API_URL||'/api';
const fresh=()=>({d:{},m:{},s:{},b:[],x:[],ob:1});
let TOKEN='',OUT=()=>{},READY=false,LOADERR=false,tm,pend=false,inflight=Promise.resolve();
export function setAuth(t,f){TOKEN=t;OUT=f}
const H=()=>({'Content-Type':'application/json',Authorization:'Bearer '+TOKEN});
const send=ka=>{if(!pend||!READY)return inflight;pend=false;const saveExamId=EXID;inflight=fetch(API+'/exams/'+saveExamId,{method:'PUT',headers:H(),keepalive:!!ka,body:JSON.stringify({data:S})}).then(async response=>{if(!response.ok){let payload={};try{payload=await response.json()}catch{}if(response.status===403&&payload.code==='HISTORICAL_DATE_LOCKED'){alert(payload.error||'Historical calendar records are locked. Your saved data is being restored.');const restored=await fetch(API+'/exams/'+saveExamId,{headers:H()});if(restored.ok&&EXID===saveExamId){const j=await restored.json();S=Object.assign(fresh(),j.data||{});ensureTopicIds(S);setPlan(S.plan||null);READY=true;render()}}else if(!ka){alert(payload.error||'Could not save your changes. Please refresh and try again.')}throw new Error(payload.error||'Save failed')}return response}).catch(()=>{});return inflight};
const save=()=>{if(!READY)return;pend=true;clearTimeout(tm);tm=setTimeout(()=>send(),500)};
addEventListener('pagehide',()=>{clearTimeout(tm);send(true)});
export function openExam(id,name){clearTimeout(tm);send();EXID=id;EXNAME=name;READY=false;LOADERR=false;S=fresh();setPlan(null);V='home';M=null;SYLM=false;SYSEL=null;SYEDIT=null;sel={pd:null,pw:null,pg:null,pm:null};render();return load()}
export async function load(){const id=EXID;try{clearTimeout(tm);await send();await inflight;if(id!==EXID)return;const r=await fetch(API+'/exams/'+id,{headers:H()});if(r.status==401){OUT();return}if(!r.ok)throw 0;const j=await r.json();if(id!=EXID)return;S=Object.assign(fresh(),j.data||{});ensureTopicIds(S);setPlan(S.plan||null);READY=true;LOADERR=false}catch(x){if(id!=EXID)return;LOADERR=true}render()}
const dd=i=>S.d[i]||(iso(i)<todayIso()?{c:[],st:'',n:''}:(S.d[i]={c:[],st:'',n:''}));
const T0=i=>isSun(i)?['Full 3-hour mock (7–10 PM)','Mock analysis + error notebook','Light formula revision (no new topics)']:['Main concept learning (7–9 PM)','Topic PYQs (9:30–11 PM)','Engineering Maths block (11:15 PM–1:15 AM)','General Aptitude (30 min)','Revise yesterday’s topic (1 h)','Update error notebook'];
const T=i=>((isPastDay(i)&&DAYS[i].gen&&!S.d[i])?[]:(DAYS[i].tasks||T0(i))).concat(dd(i).ex||[]);
const isPastDay=i=>iso(i)<todayIso();
const done=i=>T(i).filter((_,k)=>dd(i).c[k]).length,td=()=>{const n=new Date(),today=Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),n.getUTCDate()),start=Date.UTC(START.getFullYear(),START.getMonth(),START.getDate());return Math.floor((today-start)/864e5)};
const pct=i=>dd(i).st=='break'||(isPastDay(i)&&!S.d[i])||!T(i).length?null:done(i)/T(i).length,fl=i=>dd(i).st=='miss';
const col=i=>fl(i)?'#ff4d6d':dd(i).st=='break'?'#ffb020':pct(i)==null?'#b9b9c9':pct(i)>=.7?'#18c5a3':pct(i)>=.4?'#7c5cff':'#ff9f43';
const avg=a=>{a=a.filter(x=>x!=null);return a.length?a.reduce((x,y)=>x+y,0)/a.length:null},P=x=>x==null?'–':Math.round(x*100)+'%';
let V='home',M=null,sel={pd:null,pw:null,pg:null,pm:null};
const mk=n=>S.m[n]||(S.m[n]={});
function streak(){let t=Math.min(td(),N-1),s=0;if(t<0)return 0;if(!(pct(t)>=.7)&&pct(t)!=null)t--;for(;t>=0;t--){const p=pct(t);if(p==null)continue;if(p>=.7)s++;else break}return s}
function panel(i){
const d=dd(i),t=T(i),bl=(DAYS[i].tasks||T0(i)).length,c=WC[wk(i)],m=DAYS[i].m,past=isPastDay(i),hasSavedDay=!!S.d[i]&&Array.isArray(S.d[i].c),backlog=(S.studyTasks||[]).filter(task=>task.scheduledDate===iso(i));
let html=`<div class="row"><div><div class="mut">Day ${i+1} of ${N} · ${wd(i)}</div><h2>${ds(i)} ${dt(i).getFullYear()}</h2></div><span class="pill" style="background:${c}">${WN[wk(i)]}</span></div>`;
if(past)html+=`<div class="tb" style="--c:#8f8ab0"><b>🔒 Locked historical record</b>This date has passed. Its saved calendar information is read-only.</div>`;
if(isSun(i))html+=`<div class="tb" style="--c:#ff6b9d"><b>Mock test #${mn(i)}</b>Full-length mock · detailed analysis · error notebook · no new topics</div>`;
else html+=`<div class="tb" style="--c:${c}"><b>Main subject</b>${esc(m[0])}</div>${m[1]?`<div class="tb" style="--c:#7c5cff"><b>${CUST?'Notes / second topic':'Maths / revision'}</b>${esc(m[1])}</div>`:''}${CUST?'':`<div class="tb" style="--c:#ec4899"><b>Daily</b>General Aptitude (30 min)</div>`}`;
html+=`<div class="row mut"><span>${done(i)} of ${t.length} tasks done</span><span>${P(pct(i))}</span></div><div class="bar2"><i style="width:${done(i)/Math.max(1,t.length)*100}%;background:${c}"></i></div>`;
html+=t.map((x,k)=>past?`<div class="ck ${hasSavedDay&&d.c[k]?'on':''}"><span></span><div style="flex:1">${esc(x)}${hasSavedDay?'':` <small class="mut">(completion status unavailable)</small>`}</div></div>`:`<div class="ck ${d.c[k]?'on':''}" data-a="tog" data-i="${i}" data-k="${k}"><span></span><div style="flex:1">${esc(x)}</div>${k>=bl?`<button class="x" data-a="xd" data-i="${i}" data-k="${k}">✕</button>`:''}</div>`).join('');
html+=backlog.map(task=>`<div class="tb" style="--c:${task.status==='Completed'?'#18c5a3':'#7c5cff'}"><b>Backlog-linked task · ${task.status==='Completed'?'Completed':(S.missedTaskIds||[]).includes(task.id)?'Incomplete / recovery required':'Incomplete'}</b>${esc(task.title)} · ${esc(task.startTime||'')} · ${Number(task.estimatedHours)||0}h</div>`).join('');
if(past)html+=`${!hasSavedDay?`<div class="det"><b>Historical completion data unavailable</b>The older record does not contain a saved task completion checklist for this date.</div>`:''}<div class="det"><b>Saved notes</b><div style="white-space:pre-wrap">${d.n?esc(d.n):'No saved notes for this date.'}</div><div class="mut" style="margin-top:8px">${d.st==='break'?'Recorded as a break day.':d.st==='miss'?'Recorded as missed.':'Original completion status is shown above.'}</div></div>`;
else html+=`<div class="row" style="margin:10px 0;flex-wrap:nowrap"><input placeholder="+ Add a task for this day"><button class="btn" style="background:#7c5cff" data-a="xa" data-i="${i}">Add</button></div><div class="row" style="margin:12px 0"><button class="btn" style="background:#ffb020" data-a="st" data-i="${i}" data-v="break">☕ Break / rest day</button><button class="btn" style="background:#ff4d6d" data-a="st" data-i="${i}" data-v="miss">🚩 Flag as missed</button><button class="btn" style="background:#8f8ab0" data-a="st" data-i="${i}" data-v="">↺ Clear day</button></div><textarea rows="3" placeholder="Notes for this day (what went well, what to redo)…" oninput="dd(${i}).n=this.value;save()">${esc(d.n)}</textarea>`;
return html;
}
function home(){const t=td(),tc=Math.min(Math.max(t,0),N-1);let tot=0,dn=0;for(let i=0;i<N;i++){tot+=T(i).length;dn+=done(i)}const pl=dn/tot,R=48,C=2*Math.PI*R,ms=Object.values(S.m).filter(x=>x.s!=null&&x.s!=='').map(x=>Math.round(+x.s/(+x.t||100)*100));
return`<div class="card hero"><div><div class="mut">${ds(0)} ${dt(0).getFullYear()} → ${ds(N-1)} ${dt(N-1).getFullYear()}</div><h1>${PLname} Command Center</h1><div class="mut" style="margin-top:6px">${t<0?'Plan starts in '+(-t)+' day(s)':t>N-1?'Plan window finished':'Day '+(t+1)+' of '+N+' · '+(N-1-t)+' days left after today'}</div>
<div class="cd">${['d','h','m','s'].map(k=>`<div><b id="cd${k}">00</b><span>${{d:'DAYS',h:'HOURS',m:'MIN',s:'SEC'}[k]}</span></div>`).join('')}</div></div>
<svg width="130" height="130" viewBox="0 0 120 120"><defs><linearGradient id="rg"><stop offset="0" stop-color="#7c5cff"/><stop offset="1" stop-color="#ff6b9d"/></linearGradient></defs><circle cx="60" cy="60" r="${R}" fill="none" stroke="#ece8fb" stroke-width="12"/><circle cx="60" cy="60" r="${R}" fill="none" stroke="url(#rg)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${C*pl} ${C}" transform="rotate(-90 60 60)"/><text x="60" y="58" text-anchor="middle" font-size="24" font-weight="800" fill="#1d1d3a">${Math.round(pl*100)}%</text><text x="60" y="76" text-anchor="middle" font-size="10" fill="#6b6b8a">plan done</text></svg></div>
<div class="grid g4" style="margin-bottom:16px"><div class="card stat" style="margin:0"><b style="color:#ff6b9d">${streak()} 🔥</b><span>Day streak (≥70% done)</span></div><div class="card stat" style="margin:0"><b style="color:#7c5cff">${P(avg(Array.from({length:Math.max(0,Math.min(t,N-1)+1)},(_,i)=>pct(i))))}</b><span>Average daily completion</span></div><div class="card stat" style="margin:0"><b style="color:#ff4d6d">${Array.from({length:N},(_,i)=>i).filter(fl).length}</b><span>Flagged / missed days</span></div><div class="card stat" style="margin:0"><b style="color:#18c5a3">${ms.length?ms[ms.length-1]+'%':'–'}</b><span>Latest mock score</span></div></div>
<div class="grid g2"><div class="card" style="margin:0">${panel(tc)}</div><div><div class="card"><h3>Coming up</h3>${[1,2,3].filter(x=>tc+x<N).map(x=>`<div class="tb" style="--c:${WC[wk(tc+x)]};cursor:pointer" data-a="open" data-i="${tc+x}"><b>${wd(tc+x)} · ${ds(tc+x)}</b>${isSun(tc+x)?'Full-length mock day':esc(DAYS[tc+x].m[0])}</div>`).join('')||'<span class="mut">Plan complete 🎉</span>'}</div>
<div class="card"><h3>Backlog &amp; weak topics</h3><div class="mut" style="margin-bottom:10px">Manage pending topics, missed sessions, rescheduling and recovery history in the dedicated backlog workspace.</div><button class="btn" style="background:#7c5cff" data-a="backlog-go">Open backlog &amp; smart schedule →</button>
</div></div></div>`}
function month(y,m,nm){const lead=new Date(y,m,1).getDay(),n=new Date(y,m+1,0).getDate(),tdy=td();let s=`<div class="card"><h3>${nm} ${y}</h3><div class="cal">${WD.map(x=>`<div class="h">${x}</div>`).join('')}${'<div></div>'.repeat(lead)}`;
for(let d=1;d<=n;d++){const i=Math.round((new Date(y,m,d)-START)/864e5);if(i<0||i>N-1){s+=`<div class="cell">${d}</div>`;continue}const p=pct(i),c=col(i),bg=p==null?`${c}30`:fl(i)||dd(i).st=='break'?`${c}40`:`linear-gradient(0deg,${c}66 ${p*100}%,rgba(255,255,255,.6) ${p*100}%)`;
const linked=(S.studyTasks||[]).filter(task=>task.scheduledDate===iso(i)),missedLinked=linked.filter(task=>(S.missedTaskIds||[]).includes(task.id)).length;s+=`<div class="cell a ${i==tdy?'t':''}" data-a="open" data-i="${i}" style="background:${bg}">${d}<small>${missedLinked?'🚩 '+missedLinked+' recovery':linked.length?'📚 '+linked.length+' backlog':fl(i)?'🚩 missed':dd(i).st=='break'?'☕ break':isSun(i)?'📝 Mock':P(p)}</small></div>`}
return s+'</div></div>'}
function cal(){const events=Array.isArray(S.calendarEvents)?S.calendarEvents.slice().sort((a,b)=>(a.date||'').localeCompare(b.date||'')):[];return`<div class="card"><h2>Study Calendar</h2><div class="mut">Past dates open as locked historical records; today and future dates remain editable. Backlog sessions below are linked to their task and recovery history.</div><div class="lg"><span><i style="background:#18c5a3"></i>≥70% done</span><span><i style="background:#7c5cff"></i>40–69%</span><span><i style="background:#ff9f43"></i>under 40%</span><span><i style="background:#ffb020"></i>break</span><span><i style="background:#ff4d6d"></i>missed / flagged</span></div></div><div class="grid g2">${months()}</div><div class="card"><h2>Backlog calendar events</h2>${events.length?events.map(ev=>`<div class="tb" style="--c:${ev.status==='Completed'?'#18c5a3':ev.status==='Missed'?'#ff6b6b':'#7c5cff'};cursor:pointer" data-a="backlog-open" data-id="${esc(ev.backlogId)}"><b>${esc(ev.date)} · ${esc(ev.startTime||'')}</b>${esc(ev.title)} · ${esc((S.missedTaskIds||[]).includes(ev.taskId)?'Missed / recovery required':ev.status)} · ${Number(ev.durationHours)||0}h <small>Open linked backlog / task →</small></div>`).join(''):'<div class="mut">No backlog calendar events yet.</div>'}</div>`}
const wkStats=w=>{const ix=Array.from({length:N},(_,i)=>i).filter(i=>wk(i)==w),tt=ix.reduce((a,i)=>a+T(i).length,0),dn=ix.reduce((a,i)=>a+done(i),0);return{ix,tt,dn,a:avg(ix.map(pct)),fl:ix.filter(fl).length,br:ix.filter(i=>dd(i).st=='break').length}};
function axis(W,H,p){return[0,50,100].map(v=>{const y=H-v*(H-20)/100;return`<line x1="${p}" x2="${W-6}" y1="${y}" y2="${y}" stroke="#d9d4f5" stroke-dasharray="4"/><text x="2" y="${y+4}" font-size="11" fill="#6b6b8a">${v}%</text>`}).join('')}
function prog(){const t=td(),W=900,H=220,p=34,bw=(W-p-6)/N;let a=`<svg viewBox="0 0 ${W} ${H+24}" class="ch">${axis(W,H,p)}`;
for(let i=0;i<N;i++){const q=pct(i),h=q==null||fl(i)?6:Math.max(q*(H-20),4);a+=`<rect class="bar ${sel.pd===i?'on':''}" data-a="pd" data-i="${i}" x="${p+i*bw+1}" y="${H-h}" width="${bw-3}" height="${h}" rx="4" fill="${q==null?'#b9b9c9':i>t&&!fl(i)?'#d9d4f5':col(i)}"/>`;if(isSun(i))a+=`<text x="${p+i*bw}" y="${H+16}" font-size="10" fill="#6b6b8a">${ds(i)}</text>`}a+='</svg>';
const dp=sel.pd!=null?`<div class="det"><b>Day ${sel.pd+1} · ${wd(sel.pd)} ${ds(sel.pd)}</b><br>${done(sel.pd)} of ${T(sel.pd).length} tasks completed (${P(pct(sel.pd))}). ${fl(sel.pd)?'🚩 Flagged as missed.':dd(sel.pd).st=='break'?'☕ Marked as a break.':''}<br><span class="mut">${isSun(sel.pd)?'Mock day':esc(DAYS[sel.pd].m[0])}</span><br><button class="btn" style="background:#7c5cff;margin-top:8px" data-a="open" data-i="${sel.pd}">Open this day</button></div>`:'<div class="det mut">Tap a bar to see exactly what was done that day.</div>';
let b=`<svg viewBox="0 0 ${W} ${H+24}" class="ch">${axis(W,H,p)}`;const bw2=(W-p-6)/NW;for(let w=0;w<NW;w++){const s=wkStats(w),h=Math.max((s.a||0)*(H-20),4);b+=`<rect class="bar ${sel.pw===w?'on':''}" data-a="pw" data-i="${w}" x="${p+w*bw2+bw2*.15}" y="${H-h}" width="${bw2*.7}" height="${h}" rx="10" fill="${WC[w]}"/><text x="${p+w*bw2+bw2/2}" y="${H+16}" font-size="12" text-anchor="middle" fill="#6b6b8a">${NW>8?'W'+(w+1):WN[w]}</text>`}b+='</svg>';
const wd2=sel.pw!=null?(s=>`<div class="det"><b>${WN[sel.pw]} · ${WK[sel.pw]}</b><br>${P(s.a)} average completion · ${s.dn}/${s.tt} tasks done · ${s.br} break day(s) · ${s.fl} flagged day(s)<br>${wkMock(sel.pw)}</div>`)(wkStats(sel.pw)):'<div class="det mut">Tap a weekly bar for the full week summary.</div>';
let pts=[],c=0,n=0;for(let i=0;i<=Math.min(t,N-1);i++){const q=pct(i);if(q==null)continue;c+=q;n++;pts.push({i,v:c/n,n})}
const X=k=>p+k*(W-p-20)/Math.max(pts.length-1,1),Y=v=>H-v*(H-20);let g=`<svg viewBox="0 0 ${W} ${H+24}" class="ch">${axis(W,H,p)}`;
if(pts.length){g+=`<path d="M${pts.map((q,k)=>X(k)+','+Y(q.v)).join('L')}" fill="none" stroke="url(#gl)" stroke-width="4" stroke-linecap="round"/><defs><linearGradient id="gl"><stop offset="0" stop-color="#7c5cff"/><stop offset="1" stop-color="#ff6b9d"/></linearGradient></defs>`+pts.map((q,k)=>`<circle class="bar" data-a="pg" data-i="${k}" cx="${X(k)}" cy="${Y(q.v)}" r="${sel.pg===k?9:6}" fill="#fff" stroke="#7c5cff" stroke-width="3"/>`).join('')}else g+=`<text x="${W/2}" y="${H/2}" text-anchor="middle" fill="#6b6b8a">Your growth line appears once the plan starts.</text>`;g+='</svg>';
const gd=sel.pg!=null&&pts[sel.pg]?`<div class="det"><b>Up to Day ${pts[sel.pg].i+1} (${ds(pts[sel.pg].i)})</b><br>Running average completion: <b>${P(pts[sel.pg].v)}</b> across ${pts[sel.pg].n} active day(s). Day’s own score: ${P(pct(pts[sel.pg].i))}.</div>`:'<div class="det mut">Tap a point to see your running average on that day.</div>';
const snapshots=Array.isArray(S.progressSnapshots)?S.progressSnapshots.slice().sort((a,b)=>a.date.localeCompare(b.date)):[];const recentSnapshots=snapshots.slice(-30),maxBacklog=Math.max(1,...recentSnapshots.map(x=>Math.max(x.tasksScheduled||0,x.tasksCompleted||0,x.tasksMissed||0))),backlogW=860/Math.max(1,recentSnapshots.length),backlogGraph=recentSnapshots.length?`<svg viewBox="0 0 900 190" class="ch"><line x1="34" x2="894" y1="160" y2="160" stroke="#d9d4f5"/><line x1="34" x2="894" y1="97.5" y2="97.5" stroke="#d9d4f5" stroke-dasharray="4"/><line x1="34" x2="894" y1="35" y2="35" stroke="#d9d4f5" stroke-dasharray="4"/><text x="4" y="164" font-size="10" fill="#6b6b8a">0</text><text x="4" y="101" font-size="10" fill="#6b6b8a">${Math.ceil(maxBacklog/2)}</text><text x="4" y="39" font-size="10" fill="#6b6b8a">${maxBacklog}</text>${recentSnapshots.map((x,i)=>{const base=34+i*backlogW,scale=125/maxBacklog;return `<g><title>${esc(x.date)}: ${x.tasksScheduled||0} scheduled, ${x.tasksCompleted||0} completed, ${x.tasksMissed||0} missed</title><rect x="${base+backlogW*.08}" y="${160-(x.tasksScheduled||0)*scale}" width="${backlogW*.24}" height="${(x.tasksScheduled||0)*scale}" rx="3" fill="#7c5cff"/><rect x="${base+backlogW*.38}" y="${160-(x.tasksCompleted||0)*scale}" width="${backlogW*.24}" height="${(x.tasksCompleted||0)*scale}" rx="3" fill="#18c5a3"/><rect x="${base+backlogW*.68}" y="${160-(x.tasksMissed||0)*scale}" width="${backlogW*.24}" height="${(x.tasksMissed||0)*scale}" rx="3" fill="#ff6b6b"/><text x="${base+backlogW/2}" y="178" font-size="9" text-anchor="middle" fill="#6b6b8a">${esc(x.date.slice(5))}</text></g>`}).join('')}</svg>`:'<div class="mut">No backlog history yet.</div>';const history=`<div class="card"><h2>Backlog task activity</h2><div class="mut">Daily scheduled, completed and missed counts from saved progress snapshots. No historical values are generated.</div><div class="lg"><span><i style="background:#7c5cff"></i>Scheduled</span><span><i style="background:#18c5a3"></i>Completed</span><span><i style="background:#ff6b6b"></i>Missed</span></div>${backlogGraph}<h3>Backlog daily history</h3>${snapshots.length?`<div class="backlog-snapshot-list">${snapshots.slice().reverse().slice(0,30).map(x=>`<div><b>${esc(x.date)}</b><span>${x.tasksScheduled||0} scheduled · ${x.tasksCompleted||0} completed · ${x.tasksMissed||0} missed</span><span>${Number(x.studyHoursPlanned||0).toFixed(1)}h planned · ${Number(x.studyHoursActual||0).toFixed(1)}h actual</span></div>`).join('')}</div>`:'<div class="mut">No backlog history yet.</div>'}</div>`;return history+`<div class="card"><h2>Daily progress</h2><div class="mut">Each bar is one day. Green ≥70%, purple 40–69%, orange under 40%, amber break, red missed, grey upcoming.</div>${a}${dp}</div><div class="card"><h2>Weekly progress</h2>${b}${wd2}</div><div class="card"><h2>Growth curve</h2><div class="mut">Running average of daily completion since Day 1 — a rising line means you are getting more consistent.</div>${g}${gd}</div>`}
const todayIso=()=>new Date().toISOString().slice(0,10),pcx=m=>Math.round(m.s/m.t*100);
let XM=null;
function mchart(){const W=900,H=240,p=34,items=[];
for(let n=0;n<MC();n++){const m=S.m[n];if(m&&m.s!==undefined&&m.s!==''&&!isNaN(+m.s)){const d=n<MD.length?dt(MD[n]):pdate(m.date);items.push({k:'s',n,v:+m.s/(+m.t||100)*100,d:d?d.getTime():1e15+n,l:'M'+(n+1)})}}
(S.x||[]).forEach((m,k)=>items.push({k:'x',n:k,v:m.s/m.t*100,d:(pdate(m.date)||new Date(0)).getTime(),l:'S'+(k+1)}));
items.sort((a,b)=>a.d-b.d);const X=i=>p+30+i*(W-p-60)/Math.max(items.length-1,1),Y=v=>H-Math.min(v,100)*(H-20)/100;
let s=`<svg viewBox="0 0 ${W} ${H+28}" class="ch">${[0,25,50,75,100].map(v=>`<line x1="${p}" x2="${W-6}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d9d4f5" stroke-dasharray="4"/><text x="2" y="${Y(v)+4}" font-size="11" fill="#6b6b8a">${v}%</text>`).join('')}<line x1="${p}" x2="${W-6}" y1="${Y(60)}" y2="${Y(60)}" stroke="#18c5a3" stroke-width="2"/><text x="${W-6}" y="${Y(60)-6}" text-anchor="end" font-size="12" font-weight="700" fill="#18c5a3">Goal 60%</text>`;
if(items.length>1)s+=`<path d="M${items.map((q,i)=>X(i)+','+Y(q.v)).join('L')}" fill="none" stroke="#7c5cff" stroke-width="3" stroke-linecap="round" stroke-opacity=".6"/>`;
s+=items.map((q,i)=>{const x=X(i),y=Y(q.v),c=q.v>=60?'#18c5a3':'#ff9f43',on=q.k=='s'?sel.pm===q.n:sel.px===q.n,
sh=q.k=='s'?`<circle class="bar ${on?'on':''}" data-a="pm" data-i="${q.n}" cx="${x}" cy="${y}" r="9" fill="${c}" stroke="#fff" stroke-width="3"/>`:`<rect class="bar ${on?'on':''}" data-a="px" data-i="${q.n}" x="${x-8}" y="${y-8}" width="16" height="16" rx="3" transform="rotate(45 ${x} ${y})" fill="${c}" stroke="#ff6b9d" stroke-width="3"/>`;
return sh+`<text x="${x}" y="${y-16}" text-anchor="middle" font-size="12" font-weight="700">${Math.round(q.v)}%</text><text x="${x}" y="${H+20}" text-anchor="middle" font-size="12" fill="#6b6b8a">${q.l}</text>`}).join('');
if(!items.length)s+=`<text x="${W/2}" y="${H/2}" text-anchor="middle" fill="#6b6b8a">Add a mock score to see your graph.</text>`;s+='</svg>';
const m=sel.pm!=null?S.m[sel.pm]:null,xm=sel.px!=null?(S.x||[])[sel.px]:null,ac=m&&+m.a>0?Math.round((m.a-(m.w||0))/m.a*100)+'%':'–';
return s+(xm?`<div class="det"><b>◆ Self mock: ${esc(xm.name)}</b> · ${xm.date}<br>Marks ${xm.s}/${xm.t} (${pcx(xm)}%)${xm.sub?' · '+esc(xm.sub):''}<br><span class="mut">${esc(xm.r)}</span></div>`:m?`<div class="det"><b>Scheduled mock #${sel.pm+1} · ${mdate(sel.pm)}</b><br>Score ${m.s}/${m.t||100} · Attempted ${m.a||'–'} · Wrong ${m.w||'–'} · Accuracy ${ac}<br>Weakest subject: ${esc(m.sub)||'–'} · Time issue: ${esc(m.tm)||'–'}<br><span class="mut">${esc(m.n)}</span></div>`:'<div class="det mut">Tap a point for details. Circles are scheduled mocks, diamonds are self-added tests.</div>')}
const selfCard=()=>{const L2=(S.x||[]).map((m,k)=>({m,k})).sort((a,b)=>(a.m.date||'').localeCompare(b.m.date||''));
return`<div class="card"><div class="row"><div><h3 style="margin:0">Self mock tests</h3><div class="mut">Extra tests you add yourself. They never change your daily schedule.</div></div><button class="btn" style="background:linear-gradient(135deg,#ff6b9d,#ff9f43)" data-a="xn">+ Add self mock test</button></div>${L2.length?L2.map(({m,k})=>`<div class="tb" style="--c:#ff6b9d"><div class="row"><div><b>${esc(m.name)}</b>${m.date} · ${m.s}/${m.t} (${pcx(m)}%)${m.sub?' · '+esc(m.sub):''}${m.r?'<br><span class="mut">'+esc(m.r)+'</span>':''}</div><div><button class="chip" data-a="xe" data-i="${k}">Edit</button> <button class="chip" data-a="xr" data-i="${k}">Delete</button></div></div></div>`).join(''):'<div class="mut" style="margin-top:12px">No self mock tests yet.</div>'}</div>`};
const selfForm=()=>{const m=XM>=0?S.x[XM]:{};return`<div id="modal"><div class="card"><div style="text-align:right"><button class="x" data-a="xc">✕</button></div><h2>${XM>=0?'Edit':'Add'} self mock test</h2><div class="mf" style="grid-template-columns:1fr"><label>Test name<input id="xm-n" value="${esc(m.name)}" placeholder="e.g. Extra Sunday mock"></label><label>Test date<input id="xm-d" type="date" value="${m.date||todayIso()}"></label></div><div class="mf"><label>Marks obtained<input id="xm-s" type="number" step="any" value="${m.s==null?'':m.s}"></label><label>Total marks<input id="xm-t" type="number" step="any" value="${m.t||100}"></label></div><div class="mf" style="grid-template-columns:1fr"><label>Subject / category (optional)<input id="xm-b" value="${esc(m.sub)}"></label><label>Remarks (optional)<textarea id="xm-r" rows="2">${esc(m.r)}</textarea></label></div><button class="btn" style="background:#7c5cff;width:100%;margin-top:12px" data-a="xs">Save test</button></div></div>`};
function mocks(){return`<div class="card"><h2>Mock test graph</h2><div class="mut">Every mock as a percentage of its total marks, against the 60% goal. Circles are scheduled mocks, diamonds are self-added.</div><div id="mc">${mchart()}</div></div>${selfCard()}<div class="card" style="margin-bottom:8px"><h3 style="margin:0">Scheduled mock tests</h3><div class="mut">Matched to the mock days in your plan. Type results into each card.</div></div><div class="grid g2">${Array.from({length:MC()},(_,n)=>n).map(n=>{const m=mk(n),f=(k,l,t)=>`<div><label>${l}<input type="${t||'text'}" value="${esc(m[k])}" onchange="mk(${n}).${k}=this.value;save();$('#mc').innerHTML=mchart()"></label></div>`;
return`<div class="card" style="margin:0"><div class="row"><h3 style="margin:0">Mock #${n+1}</h3><span class="pill" style="background:${WC0[n%7]}">${mdate(n)}</span></div><div class="mf">${f('name','Mock name')}${f('s','Score','number')}${f('t','Total marks','number')}${f('a','Attempted','number')}${f('w','Wrong','number')}${f('sub','Weakest subject')}${f('tm','Time-mgmt issue')}</div><div class="mf" style="grid-template-columns:1fr"><label>Three corrections for next week<textarea rows="2" onchange="mk(${n}).n=this.value;save()">${esc(m.n)}</textarea></label></div></div>`}).join('')}</div>`}
function syl(){const L=sylList(),tot=L.reduce((a,s)=>a+s.topics.length,0),dn=L.reduce((a,s)=>a+s.topics.filter(t=>t.d).length,0);
return`<div class="card"><div class="row syllabus-head"><div><h2>Syllabus</h2><div class="mut">${S.sy?'Your own syllabus: not an official list.':'Official GATE 2027 syllabus (built-in).'}</div></div><div class="row syllabus-actions">${SYLM?'<button class="btn" style="background:#18a37f" data-a="sydone">Done</button>':'<button class="btn" style="background:#7c5cff" data-a="symode">Manage Syllabus</button>'}${SYLM?'<button class="btn" style="background:#8b80b8" data-a="sa">+ Add subject</button>':''}</div></div>
${SYLM?'<div class="mut manage-hint">Select one topic to edit or delete it. Topic completion checkboxes remain independent.</div>':''}
${tot?`<div class="row mut" style="margin-top:12px"><span>Overall: ${dn} of ${tot} topics done</span><span>${Math.round(dn/tot*100)}%</span></div><div class="bar2"><i style="width:${dn/tot*100}%;background:linear-gradient(90deg,#7c5cff,#ff6b9d)"></i></div>`:'<div class="mut" style="margin-top:12px">No syllabus yet. Import it with a universal CSV (record_type = syllabus) or add a subject here.</div>'}</div>
<div class="grid g2">${L.map((sub,si)=>{const d=sub.topics.filter(t=>t.d).length,c=sub.color||PAL[si%PAL.length];return`<div class="card subject-card" style="margin:0"><div class="row"><h3 style="margin:0;color:${c}">${esc(sub.name)}</h3><span class="pill" style="background:${c}">${d}/${sub.topics.length}</span></div><div class="bar2"><i style="width:${sub.topics.length?d/sub.topics.length*100:0}%;background:${c}"></i></div>
${sub.topics.map((topic,ti)=>{const selected=SYSEL===topic.id,editing=SYEDIT===topic.id;return`<div class="topic-row ${topic.d?'completed':''} ${selected?'selected':''}" data-topic-id="${esc(topic.id)}">
<button type="button" class="topic-check" data-a="sy" data-i="${si}" data-k="${ti}" aria-label="${topic.d?'Mark incomplete':'Mark complete'}" aria-pressed="${!!topic.d}">${topic.d?'✓':''}</button>
<div class="topic-content">${editing?`<input class="topic-edit-input" id="sy-title" maxlength="240" value="${esc(topic.t)}" aria-label="Topic title"><div class="topic-edit-actions"><button class="btn" style="background:#18a37f" data-a="sysave" data-id="${esc(topic.id)}">Save</button><button class="btn" style="background:#8b80b8" data-a="sycancel">Cancel</button></div>`:`<span class="topic-title ${topic.d?'completed':''}">${esc(topic.t)}${topic.sub?' – '+esc(topic.sub):''}${topic.pr?` <small class="topic-meta">· ${esc(topic.pr)}</small>`:''}</span>`}</div>
${SYLM?`<button type="button" class="manage-select ${selected?'on':''}" data-a="sysel" data-id="${esc(topic.id)}" aria-label="Select topic for management" aria-pressed="${selected}">${selected?'✓':''}</button>`:''}
${SYLM&&selected&&!editing?`<div class="topic-manage-actions"><button class="btn" style="background:#7c5cff" data-a="syedit" data-id="${esc(topic.id)}">Edit</button><button class="btn" style="background:#ff6b75" data-a="sydelete" data-id="${esc(topic.id)}">Delete</button></div>`:''}
</div>`}).join('')}
${SYLM?`<div class="row" style="margin-top:10px"><input class="topic-new-input" id="new-topic-${si}" placeholder="+ Add topic"><button class="btn" style="background:#7c5cff" data-a="sta" data-i="${si}">Add topic</button></div>`:''}</div>`}).join('')}</div>`}
function wt(){const rows=wgList();if(!rows.length)return`<div class="card"><h2>Subject weightage</h2><div class="mut">No weightage yet. Import it with a universal CSV (record_type = weightage, with subject, min_marks and max_marks).</div></div>`;
const mx=Math.max(...rows.map(r=>r.mx),1),L=sylList();
return`<div class="card"><div class="row"><div><h2>Subject weightage</h2><div class="mut">${S.wg?'Values you provided: your own estimates, not official marks.':'Approximate historical ranges (not official).'} Each bar is filled up to the highest value in the range.</div></div>${S.wg?'<button class="btn" style="background:#8f8ab0" data-a="wd">Remove my weightage</button>':''}</div>
${rows.map((r,i)=>{const g=r.si!=null?L[r.si]:L.find(x=>NZ(x.name,r.s)),m=g&&g.topics.length?Math.round(g.topics.filter(t=>t.d).length/g.topics.length*100):null,c=r.si!=null?SY[r.si][1]:PAL[i%PAL.length];
return`<div class="wr"><div class="l"><span>${esc(r.s)}</span><span>${r.mn==r.mx?r.mx:r.mn+'–'+r.mx} marks</span></div><div class="wt"><i style="left:0;width:${r.mx/mx*100}%;background:${c}"></i></div><div class="mut">${[r.sch?'Scheduled: '+esc(r.sch):'',r.pr?'Priority: '+esc(r.pr):'',m!=null?'Mastery '+m+'%':'',r.n&&!/^Approximate historical/.test(r.n)?esc(r.n):''].filter(Boolean).join(' · ')}</div></div>`}).join('')}</div>`}
let R=()=>{};
export const setRender=f=>{R=f};
export function openSyllabusTopic(topicId){V='syl';SYSEL=topicId||null;SYEDIT=null;render();}
const render=()=>R();
const TABS=[['home','Today'],['cal','Calendar'],['prog','Progress'],['mock','Mocks'],['syl','Syllabus'],['wt','Weightage']];

// Render one of the existing user dashboard tabs against a temporary, isolated
// copy of a user's exam data. All interactive controls and inline handlers are
// removed/disabled before the HTML is returned to the admin read-only viewer.
export function inspectionTabHtml(data, name, tab='home') {
  const keys=['S','EXNAME','EXID','READY','LOADERR','START','END','N','DAYS','MD','NW','PLname','CUST','WN','WK','WC','V','M','sel','SYLM','SYSEL','SYEDIT','IM','PM','XM'];
  const previous=Object.fromEntries(keys.map(k=>[k,({S,EXNAME,EXID,READY,LOADERR,START,END,N,DAYS,MD,NW,PLname,CUST,WN,WK,WC,V,M,sel,SYLM,SYSEL,SYEDIT,IM,PM,XM})[k]]));
  try {
    S=Object.assign(fresh(),JSON.parse(JSON.stringify(data||{})));
    EXNAME=esc(name||'User dashboard'); EXID=''; READY=true; LOADERR=false;
    setPlan(S.plan||null); V=['home','cal','prog','mock','syl','wt'].includes(tab)?tab:'home';
    M=null;SYLM=false;SYSEL=null;SYEDIT=null;IM=null;PM=null;XM=null;sel={pd:null,pw:null,pg:null,pm:null};
    const renderers={home,cal,prog,mock:mocks,syl,wt};
    let html=renderers[V]();
    // The embedded React read-only preview does not run the standalone dashboard timer.
    // Populate the countdown values while rendering so it never remains stuck at 00.
    if (V === 'home') {
      const remaining = Math.max(0, END - Date.now());
      const countdown = {
        d: Math.floor(remaining / 864e5),
        h: Math.floor(remaining / 36e5) % 24,
        m: Math.floor(remaining / 6e4) % 60,
        s: Math.floor(remaining / 1e3) % 60
      };
      for (const [key, value] of Object.entries(countdown)) {
        const formatted = String(value).padStart(2, '0');
        html = html.replace(new RegExp(`(<b id="cd${key}">)00(</b>)`), `$1${formatted}$2`);
      }
    }
    html=html.replace(/\sdata-[\w-]+="[^"]*"/g,'').replace(/\son[a-z]+="[^"]*"/gi,'');
    html=html.replace(/<button\b(?![^>]*\bdisabled\b)/gi,'<button disabled').replace(/<input\b(?![^>]*\bdisabled\b)/gi,'<input disabled').replace(/<select\b/gi,'<select disabled').replace(/<textarea\b/gi,'<textarea readonly');
    return html;
  } finally {
    ({S,EXNAME,EXID,READY,LOADERR,START,END,N,DAYS,MD,NW,PLname,CUST,WN,WK,WC,V,M,sel,SYLM,SYSEL,SYEDIT,IM,PM,XM}=previous);
  }
}

export function openExport(){PM='exp';render()}
export const appHtml=()=>{if(LOADERR)return'<div class="card"><h3>Could not reach the server</h3><button class="btn" style="background:#7c5cff" data-a="retry">Retry</button></div>';if(!READY)return'<div class="card">Loading your planner…</div>';
const tabs=TABS;
return`<nav>${tabs.map(t=>`<button class="${V==t[0]?'on':''}" data-a="tab" data-v="${t[0]}">${t[1]}</button>`).join('')}</nav>`+({home,cal,prog,mock:mocks,syl,wt})[V]()+dataCard()};
export const modalHtml=()=>!READY?'':IM?importModal():PM?pickModal():XM!=null?selfForm():M!=null?`<div id="modal" data-a="close"><div class="card"><div style="text-align:right"><button class="x" data-a="close">✕</button></div>${panel(M)}</div></div>`:'';
Object.assign(window,{dd,mk,save,mchart,$});
export function tick(){const df=Math.max(0,END-Date.now()),v={d:Math.floor(df/864e5),h:Math.floor(df/36e5)%24,m:Math.floor(df/6e4)%60,s:Math.floor(df/1e3)%60};for(const k in v){const e=$('#cd'+k);if(e)e.textContent=String(v[k]).padStart(2,'0')}}
document.addEventListener('click',e=>{const t=e.target.closest('[data-a]');if(!t)return;const a=t.dataset.a,i=+t.dataset.i,k=+t.dataset.k,v=t.dataset.v;
if(['tog','st','xa','xd'].includes(a)&&isPastDay(i)){alert('This date is a locked historical record and cannot be changed.');return}
if(a=='close'&&t.id!='modal'&&e.target.id!='modal'&&!t.classList.contains('x'))return;
if(a=='tab'){V=v;M=null}else if(a=='backlog-open'||a=='backlog-go'){window.dispatchEvent(new CustomEvent('mt-open-backlog',{detail:{itemId:t.dataset.id||null}}));return}else if(a=='open')M=i;else if(a=='close'){M=null;PM=null}else if(a=='tog'){const c=dd(i).c;c[k]=!c[k];if(dd(i).st=='break')dd(i).st=''}
else if(a=='st'){if(v==''){dd(i).st='';dd(i).c=[]}else dd(i).st=v}else if(a=='sy'){if(S.sy)S.sy[i].topics[k].d=!S.sy[i].topics[k].d;else S.s[i+'-'+k]=!S.s[i+'-'+k]}else if(a=='pd'||a=='pw'||a=='pg')sel[a]=i;else if(a=='pm'){sel.pm=i;sel.px=null}else if(a=='px'){sel.px=i;sel.pm=null}
else if(a=='ba'){const x=$('#bi').value.trim();if(x)S.b.push(x)}else if(a=='bd')S.b.splice(i,1);
else if(a=='exp'){const js=JSON.stringify(S,null,1),base=(EXNAME||'ExamTracker').normalize('NFKD').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'')||'ExamTracker',filename=base+'-backup.json';(async()=>{try{const dl=window.claude&&await claude.use('downloads');if(dl){await dl.save({filename,data:js});return}}catch(x){return}const l=document.createElement('a');l.href=URL.createObjectURL(new Blob([js],{type:'application/json'}));l.download=filename;l.click()})();return}
else if(a=='pk'){PM=v}else if(a=='im'){const q=v.split(':');IM.modes[q[0]]=q[1]}else if(a=='imc'){IM=null}
else if(a=='imok'){const r=IM.res,md=IM.modes,rep=CATS.filter(c=>r[c[0]].length&&md[c[0]]=='replace').map(c=>c[1]);if(rep.length&&!confirm('Replace existing '+rep.join(', ')+' for this exam? This cannot be undone.'))return;
let msg;try{msg=applyAll(S,r,md)}catch(x){alert(x.message);return}if(r.planner.length)setPlan(S.plan);IM=null;sel={pd:null,pw:null,pg:null,pm:null};alert('Import complete\n'+msg)}
else if(a=='symode'){if(!S.sy){S.sy=sylList().map(sub=>({...sub,topics:sub.topics.map(topic=>({...topic}))}))}ensureTopicIds(S);SYLM=true;SYSEL=null;SYEDIT=null}
else if(a=='sydone'){SYLM=false;SYSEL=null;SYEDIT=null}
else if(a=='sysel'){SYSEL=SYSEL===t.dataset.id?null:t.dataset.id;SYEDIT=null}
else if(a=='syedit'){if(!SYSEL||SYSEL!==t.dataset.id)return;SYEDIT=SYSEL}
else if(a=='sycancel'){SYEDIT=null}
else if(a=='sysave'){const topic=S.sy.flatMap(sub=>sub.topics).find(x=>x.id===t.dataset.id),input=$('#sy-title'),title=input&&input.value.trim();if(!topic||!title){alert('Enter a topic title.');return}topic.t=title.slice(0,240);SYEDIT=null}
else if(a=='sydelete'){const id=t.dataset.id;if(!SYSEL||SYSEL!==id)return;if(!confirm('Delete only this selected topic? This cannot be undone.'))return;for(const sub of S.sy){const at=sub.topics.findIndex(x=>x.id===id);if(at>=0){sub.topics.splice(at,1);break}}SYSEL=null;SYEDIT=null}
else if(a=='sa'){if(!SYLM)return;const n=prompt('Subject name');if(!n||!n.trim())return;S.sy=S.sy||[];S.sy.push({name:n.trim().slice(0,80),color:PAL[S.sy.length%PAL.length],topics:[]})}
else if(a=='sta'){if(!SYLM)return;const inp=$('#new-topic-'+i),v2=inp&&inp.value.trim();if(!v2)return;S.sy[i].topics.push({id:newTopicId(),t:v2.slice(0,240),sub:'',pr:'',n:'',d:false})}
else if(a=='wd'){if(!confirm('Remove your weightage list?'))return;S.wg=null}
else if(a=='xn'){XM=-1}else if(a=='xe'){XM=i}else if(a=='xc'){XM=null}
else if(a=='xr'){if(!confirm('Delete this self mock test?'))return;S.x.splice(i,1);sel.px=null}
else if(a=='xs'){const g=id=>($('#xm-'+id)||{value:''}).value.trim(),nm=g('n'),dv=g('d'),s=parseFloat(g('s')),tt=parseFloat(g('t'));if(!nm||!dv||isNaN(s)||!(tt>0)||s>tt||s<0){alert('Enter a name, a date, marks obtained and total marks (marks cannot exceed the total).');return}const rec={name:nm.slice(0,80),date:dv,s,t:tt,sub:g('b').slice(0,60),r:g('r').slice(0,300)};S.x=S.x||[];if(XM>=0)S.x[XM]=rec;else S.x.push(rec);XM=null}
else if(a=='xa'){const inp=t.parentElement.querySelector('input'),v2=inp.value.trim();if(!v2)return;(dd(i).ex=dd(i).ex||[]).push(v2.slice(0,120))}
else if(a=='xd'){const bl=(DAYS[i].tasks||T0(i)).length,d=dd(i),extraIndex=k-bl;d.ex.splice(extraIndex,1);if(Array.isArray(d.exIds))d.exIds.splice(extraIndex,1);d.c.splice(k,1)}
else if(a=='dl'){dlAct(v);PM=null}
else if(a=='obd'||a=='def'){if(a=='def'&&!confirm('Switch to the built-in GATE template? Your imported plan, syllabus and weightage will be replaced and daily ticks cleared (mocks are kept).'))return;S.plan=null;S.sy=null;S.wg=null;S.ob=1;S.d={};setPlan(null)}
else if(a=='logout'){OUT();return}else if(a=='retry'){load();return}
else if(a=='rst'){if(!confirm('Erase all progress, mocks and notes?'))return;S=fresh();setPlan(null)}
save();render()});

document.addEventListener('change',e=>{const f=e.target.dataset&&e.target.dataset.f,file=e.target.files&&e.target.files[0];if(f!='data'||!file)return;
const rd=new FileReader();rd.onload=()=>{try{IM=makeIM(parseImport(rd.result));PM=null}catch(x){alert(x.message)}render()};rd.readAsText(file);e.target.value=''});

// Read-only notification snapshot for the React notification centre.
// Uses the currently loaded exam plan and its saved daily checklist state.
export function getNotificationSnapshot(){
  if(!READY || !EXID) return null;
  const now=new Date(),today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const dayIndex=Math.floor((new Date(now.getFullYear(),now.getMonth(),now.getDate())-new Date(START.getFullYear(),START.getMonth(),START.getDate()))/86400000);
  const tasks=dayIndex>=0&&dayIndex<DAYS.length?T(dayIndex):[];
  const state=dayIndex>=0&&dayIndex<DAYS.length?(S.d[dayIndex]||{}):{};
  const checks=Array.isArray(state.c)?state.c:[];
  const taskItems=tasks.map((title,index)=>({title,done:!!checks[index]}));
  const mocks=MD.map(index=>{const d=dt(index);return {date:`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`,name:DAYS[index].m?.[0]||`Scheduled mock test`};});
  (S.x||[]).forEach(mock=>{if(mock.date)mocks.push({date:mock.date,name:mock.name||'Self mock test'});});
  return {examId:EXID,examName:EXNAME,today,dayIndex,tasks:taskItems,completed:taskItems.filter(x=>x.done).length,pending:taskItems.filter(x=>!x.done).length,total:taskItems.length,mocks};
}

export function previewCSV(text){const r=parseImport(text);return {kind:r.kind,counts:{planner:r.planner.length,syllabus:r.syllabus.length,weightage:r.weightage.length,mocks:r.mocks.length},errors:r.errors.slice(),duplicates:r.dups,total:r.planner.length+r.syllabus.length+r.weightage.length+r.mocks.length}}
export function initialFromCSV(text){const res=parseImport(text);const total=res.planner.length+res.syllabus.length+res.weightage.length+res.mocks.length;if(!total)throw new Error('The CSV contains no valid records. Review the row errors and correct the file.');const st={d:{},m:{},s:{},b:[],x:[],ob:1,plan:null},all=Object.fromEntries(CATS.map(c=>[c[0],'replace']));applyAll(st,res,all);if(!res.planner.length)st.plan=blankPlan(todayIso(),45,'');return st}
export const parsePlanCSV=t=>initialFromCSV(t).plan,sampleCSV=()=>dlAct('sample-full');
export const blankPlan=(start,n,exam)=>({start,exam:exam||'',days:Array.from({length:n},()=>({m:'Study day: add tasks below, or import a CSV plan',x:'',t:[],k:false}))});
export const _t={parseImport,applyAll,SAMPLE,dlAct,UH,sylList,wgList};
