import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { SY as BUILTIN_SYLLABUS } from '../frontend/src/data.js';
import { utcToday, validDateOnly, isPastDate, protectHistoricalCalendar, syncCustomPlannerTaskRecords, markMissedForRecovery } from './calendar-integrity.js';

const SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.length < 16) { console.error('Set JWT_SECRET (16+ characters) in backend/.env'); process.exit(1); }

const app = express();
app.set('trust proxy', 1);
app.use(cors({ origin: process.env.CLIENT_ORIGIN || true }));
app.use(express.json({ limit: '2mb' }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: 40, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts. Try again in a few minutes.' } }));
const accountActionLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 8, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many account security attempts. Please wait and try again.' } });

// ---- models
const User = mongoose.model('User', new mongoose.Schema({
  name: { type: String, trim: true, maxlength: 80, default: '' },
  email: { type: String, unique: true, lowercase: true, trim: true, required: true },
  hash: { type: String, required: true },
  role: { type: String, enum: ['USER','ADMIN'], default: 'USER', index: true },
  status: { type: String, enum: ['ACTIVE','SUSPENDED'], default: 'ACTIVE', index: true },
  lastLoginAt: { type: Date, default: null, index: true },
  resetHash: String, resetExp: Date,
}, { timestamps: true }));
User.schema.index({ createdAt: -1 });

const activitySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  type: { type: String, required: true, index: true },
  at: { type: Date, default: Date.now, index: true },
  examId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
  recordId: { type: String, default: '' },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { versionKey: false });
activitySchema.index({ userId: 1, at: -1 });
activitySchema.index({ type: 1, at: -1 });
const ActivityLog = mongoose.model('ActivityLog', activitySchema);

const adminAuditSchema = new mongoose.Schema({
  adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  action: { type: String, required: true, index: true },
  targetUserId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
  targetExamId: { type: mongoose.Schema.Types.ObjectId, default: null },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  at: { type: Date, default: Date.now, index: true },
}, { versionKey: false });
adminAuditSchema.index({ adminId: 1, at: -1 });
const AdminAudit = mongoose.model('AdminAudit', adminAuditSchema);

// One document per exam. `data` holds that exam's plan, ticks, mocks, notes and backlog, so exams never share data.
const examSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, trim: true, required: true, maxlength: 80 },
  primary: { type: Boolean, default: false },
  archived: { type: Boolean, default: false },
  data: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true, minimize: false, optimisticConcurrency: true });
examSchema.index({ user: 1, primary: 1 });
const Exam = mongoose.model('Exam', examSchema);

// ---- helpers
const ah = (fn) => (req, res, next) => fn(req, res).catch(next);
const sign = (u, remember) => jwt.sign({ id: u._id }, SECRET, { expiresIn: remember === false ? '1d' : '30d' });
const auth = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return res.status(401).json({ error: 'Please log in again' });
    const decoded = jwt.verify(header.slice(7), SECRET);
    const user = await User.findById(decoded.id).select('_id role status');
    if (!user) return res.status(401).json({ error: 'Please log in again' });
    if (user.status === 'SUSPENDED') return res.status(403).json({ error: 'This account is suspended. Contact support.' });
    req.uid = String(user._id); req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Please log in again' });
  }
};
const requireAdmin = (req,res,next) => req.user?.role === 'ADMIN'
  ? next() : res.status(403).json({ error: 'Administrator access required.' });
const logActivity = (userId,type,metadata={},examId=null,recordId='') => ActivityLog.create({userId,type,metadata,examId,recordId}).catch(e=>console.error('Activity log write failed:',e.message));
const logAdmin = (adminId,action,targetUserId=null,targetExamId=null,metadata={}) => AdminAudit.create({adminId,action,targetUserId,targetExamId,metadata}).catch(e=>console.error('Admin audit write failed:',e.message));
const safeUser = u => ({ id:String(u._id), name:u.name||'', email:u.email, role:u.role||'USER', status:u.status||'ACTIVE', createdAt:u.createdAt, updatedAt:u.updatedAt, lastLoginAt:u.lastLoginAt||null });
const mine = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) { res.status(400).json({ error: 'Bad exam id' }); return null; }
  const ex = await Exam.findOne({ _id: req.params.id, user: req.uid });   // ownership check on every exam route
  if (!ex) res.status(404).json({ error: 'Exam not found' });
  return ex;
};
const validPw = (p) => typeof p === 'string' && p.length >= 6 && p.length <= 200;
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

// ---- auth
app.get('/api/health', (_, res) => res.json({ ok: true }));
app.post('/api/auth/register', ah(async (req, res) => {
  const { name, email, password, confirmPassword, remember } = req.body || {};
  if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email) || !validPw(password)) return res.status(400).json({ error: 'Enter a valid email and a password between 6 and 200 characters.' });
  if (typeof confirmPassword !== 'string' || password !== confirmPassword) return res.status(400).json({ error: 'Password and confirmation do not match.' });
  try {
    const registeredAt = new Date();
    const u = await User.create({ name: String(name || '').slice(0, 80), email, hash: await bcrypt.hash(password, 10), role:'USER', status:'ACTIVE', lastLoginAt: registeredAt });
    await logActivity(u._id,'USER_REGISTERED',{source:'public_registration'});
    res.json({ token: sign(u, remember) });
  }
  catch (e) { if (e.code === 11000) return res.status(409).json({ error: 'Email already registered' }); throw e; }
}));
app.post('/api/auth/login', ah(async (req, res) => {
  const { email, password, remember } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') return res.status(401).json({ error: 'Wrong email or password' });
  const u = await User.findOne({ email: email.toLowerCase().trim() });
  if (!u || !(await bcrypt.compare(password, u.hash))) return res.status(401).json({ error: 'Wrong email or password' });
  if (u.status === 'SUSPENDED') return res.status(403).json({ error: 'This account is suspended. Contact support.' });
  u.lastLoginAt = new Date(); await u.save();
  await logActivity(u._id,'USER_LOGIN',{method:'password'});
  res.json({ token: sign(u, remember), role:u.role||'USER' });
}));
// No email service is wired in: the reset code is printed in the SERVER console. Connect an email provider to send it.
app.post('/api/auth/forgot', ah(async (req, res) => {
  const u = await User.findOne({ email: String(req.body?.email || '').toLowerCase().trim() });
  if (u) {
    const code = crypto.randomBytes(16).toString('hex');
    u.resetHash = crypto.createHash('sha256').update(code).digest('hex'); u.resetExp = new Date(Date.now() + 3600e3); await u.save();
    console.log(`PASSWORD RESET CODE for ${u.email}: ${code} (valid 1 hour)`);
  }
  res.json({ message: 'If that email exists, a reset code has been generated. Enter it below.' });
}));
app.post('/api/auth/reset', ah(async (req, res) => {
  const { token, password, confirmPassword } = req.body || {};
  if (!validPw(password)) return res.status(400).json({ error: 'Password must be between 6 and 200 characters.' });
  if (typeof confirmPassword !== 'string' || password !== confirmPassword) return res.status(400).json({ error: 'Password and confirmation do not match.' });
  const u = await User.findOne({ resetHash: crypto.createHash('sha256').update(String(token || '')).digest('hex'), resetExp: { $gt: new Date() } });
  if (!u) return res.status(400).json({ error: 'Invalid or expired reset code' });
  u.hash = await bcrypt.hash(password, 10); u.resetHash = undefined; u.resetExp = undefined; await u.save();
  await logActivity(u._id,'PASSWORD_RESET',{});
  res.json({ message: 'Password updated. You can log in now.' });
}));
app.get('/api/me', auth, ah(async (req, res) => {
  const u = await User.findById(req.uid).select('name email role status'); if (!u) return res.status(401).json({ error: 'Please log in again' });
  res.json({ name: u.name || u.email.split('@')[0], email: u.email, role:u.role||'USER', status:u.status||'ACTIVE' });
}));

app.patch('/api/me', auth, ah(async (req,res)=>{
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.length > 80) return res.status(400).json({error:'Name must be between 1 and 80 characters.'});
  const u = await User.findById(req.uid).select('name email role status');
  if (!u) return res.status(401).json({error:'Please log in again.'});
  u.name = name; await u.save();
  await logActivity(u._id,'PROFILE_UPDATED',{name});
  res.json({name:u.name,email:u.email,role:u.role||'USER',status:u.status||'ACTIVE'});
}));

app.post('/api/me/logout', auth, ah(async (req,res)=>{ await logActivity(req.uid,'USER_LOGOUT',{}); res.json({ok:true}); }));

// Change password: the authenticated user must prove knowledge of the current password.
app.post('/api/me/password', auth, accountActionLimit, ah(async (req, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body || {};
  if (!validPw(currentPassword)) return res.status(400).json({ error: 'Enter your current password.' });
  if (!validPw(newPassword)) return res.status(400).json({ error: 'New password must be between 6 and 200 characters.' });
  if (typeof confirmPassword !== 'string' || newPassword !== confirmPassword) return res.status(400).json({ error: 'New password and confirmation do not match.' });
  if (currentPassword === newPassword) return res.status(400).json({ error: 'New password must be different from your current password.' });
  const u = await User.findById(req.uid);
  if (!u) return res.status(401).json({ error: 'Please log in again.' });
  const matches = await bcrypt.compare(currentPassword, u.hash);
  if (!matches) return res.status(400).json({ error: 'Current password is incorrect.' });
  u.hash = await bcrypt.hash(newPassword, 10);
  u.resetHash = undefined;
  u.resetExp = undefined;
  await u.save();
  await logActivity(u._id,'PASSWORD_CHANGED',{});
  res.json({ ok: true, message: 'Password changed successfully.' });
}));

// Delete only the authenticated account and its owned exam documents.
// A transaction prevents an account being half-deleted if one operation fails.
app.delete('/api/me', auth, accountActionLimit, ah(async (req, res) => {
  const { currentPassword, confirmation } = req.body || {};
  if (confirmation !== 'DELETE') return res.status(400).json({ error: 'Type DELETE to confirm account deletion.' });
  if (!validPw(currentPassword)) return res.status(400).json({ error: 'Enter your current password to continue.' });
  const u = await User.findById(req.uid);
  if (!u) return res.status(401).json({ error: 'Please log in again.' });
  if (!(await bcrypt.compare(currentPassword, u.hash))) return res.status(400).json({ error: 'Current password is incorrect.' });

  await logActivity(u._id,'ACCOUNT_DELETED',{selfService:true});
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await Exam.deleteMany({ user: u._id }, { session });
      const removed = await User.deleteOne({ _id: u._id }, { session });
      if (removed.deletedCount !== 1) throw new Error('Account deletion did not complete.');
    });
  } catch (e) {
    const transactionUnsupported = /transaction numbers are only allowed|replica set|does not support transactions|not supported/i.test(String(e.message || ''));
    if (transactionUnsupported) {
      return res.status(503).json({ error: 'Account deletion is unavailable because the database does not support transactions. Use MongoDB Atlas or a replica-set MongoDB deployment; no account data was intentionally deleted.' });
    }
    throw e;
  } finally {
    await session.endSession();
  }
  res.json({ ok: true, message: 'Account and its ExamTracker data were deleted.' });
}));

// ---- exams (all scoped to the logged-in user)
app.get('/api/exams', auth, ah(async (req, res) => {
  res.json(await Exam.find({ user: req.uid }).select('name primary archived createdAt').sort({ createdAt: 1 }));
}));
app.post('/api/exams', auth, ah(async (req, res) => {
  const { name, primary, data } = req.body || {};
  if (!String(name || '').trim()) return res.status(400).json({ error: 'Exam name is required' });
  const count = await Exam.countDocuments({ user: req.uid });
  const makePrimary = count === 0 || primary === true;
  if (makePrimary) await Exam.updateMany({ user: req.uid }, { primary: false });
  const ex = await Exam.create({ user: req.uid, name: String(name).trim(), primary: makePrimary, data: isObj(data) ? data : {} });
  await logActivity(req.uid,'EXAM_CREATED',{name:ex.name},ex._id);
  res.json({ _id: ex._id });
}));
app.get('/api/exams/:id', auth, ah(async (req, res) => {
  const ex = await mine(req, res); if (ex) res.json({ _id: ex._id, name: ex.name, primary: ex.primary, data: ex.data });
}));
app.put('/api/exams/:id', auth, ah(async (req, res) => {
  const ex = await mine(req, res); if (!ex) return;
  if (!isObj(req.body?.data)) return res.status(400).json({ error: 'Invalid data' });
  let incoming = { ...req.body.data };
  const current = ex.data || {};
  const protection = protectHistoricalCalendar(current, incoming, localToday());
  if (!protection.ok) return res.status(403).json({ error: protection.error, code: 'HISTORICAL_DATE_LOCKED' });
  incoming = protection.data;
  const activity=[];
  const oldTopics = new Map((Array.isArray(current.sy)?current.sy:[]).flatMap(sub=>(sub.topics||[]).map(t=>[String(t.id),{done:!!t.d,name:t.t,subject:sub.name}])));
  const newTopics = (Array.isArray(incoming.sy)?incoming.sy:[]).flatMap(sub=>(sub.topics||[]).map(t=>({id:String(t.id),done:!!t.d,name:t.t,subject:sub.name})));
  for (const topic of newTopics) if(topic.done && !oldTopics.get(topic.id)?.done) activity.push({type:'SYLLABUS_TOPIC_COMPLETED',metadata:{topic:topic.name,subject:topic.subject},recordId:topic.id});
  for (const [key,value] of Object.entries(incoming.s||{})) if(value===true && !(current.s||{})[key]) activity.push({type:'SYLLABUS_TOPIC_COMPLETED',metadata:{topicId:`gate-${key}`},recordId:`gate-${key}`});
  const oldPlan=Array.isArray(current.plan?.days)?current.plan.days:[],newPlan=Array.isArray(incoming.plan?.days)?incoming.plan.days:[];
  newPlan.forEach((day,dayIndex)=>{const before=Array.isArray(oldPlan[dayIndex]?.t)?oldPlan[dayIndex].t:[];for(const task of (Array.isArray(day.t)?day.t:[]))if(typeof task==='string'&&!before.includes(task))activity.push({type:'TASK_CREATED',metadata:{title:task,dayIndex,source:'planner'},recordId:`planner-${dayIndex}-${task.slice(0,50)}`});});
  const oldDays=current.d||{},newDays=incoming.d||{};
  for(const [dayKey,day] of Object.entries(newDays)){const old=oldDays[dayKey]||{},oldExtra=Array.isArray(old.ex)?old.ex:[],extra=Array.isArray(day?.ex)?day.ex:[];for(const task of extra)if(typeof task==='string'&&!oldExtra.includes(task))activity.push({type:'TASK_CREATED',metadata:{title:task,dayIndex:Number(dayKey),source:'planner-extra'},recordId:`planner-extra-${dayKey}-${task.slice(0,50)}`});const checks=Array.isArray(day?.c)?day.c:[],oldChecks=Array.isArray(old.c)?old.c:[];checks.forEach((done,index)=>{if(done===true&&oldChecks[index]!==true){const base=Array.isArray(newPlan[Number(dayKey)]?.t)?newPlan[Number(dayKey)].t:[],title=base[index]||extra[index-base.length]||`Planner task ${index+1}`;activity.push({type:'TASK_COMPLETED',metadata:{title,dayIndex:Number(dayKey),taskIndex:index,source:'planner'},recordId:`planner-${dayKey}-${index}`});}});}
  // The legacy planner still PUTs its whole exam payload. Keep server-managed
  // backlog/task/calendar/history fields from the latest document.
  for (const key of ['backlogItems','studyTasks','calendarEvents','progressEvents','progressSnapshots','plannerTaskRecords','missedTaskIds']) incoming[key] = Array.isArray(current[key]) ? current[key] : [];
  syncCustomPlannerTaskRecords(current, incoming, ex._id);
  ex.data = incoming; ex.markModified('data');
  try { await ex.save(); await Promise.all(activity.map(x=>logActivity(req.uid,x.type,x.metadata,ex._id,x.recordId))); res.json({ ok: true }); }
  catch (e) { if (e.name === 'VersionError') return res.status(409).json({ error: 'This exam changed in another request. Refresh and try again.' }); throw e; }
}));
app.patch('/api/exams/:id', auth, ah(async (req, res) => {
  const ex = await mine(req, res); if (!ex) return;
  const { name, primary, archived } = req.body || {};
  if (typeof name === 'string' && name.trim()) ex.name = name.trim().slice(0, 80);
  if (archived === true && (ex.primary || primary === true)) return res.status(400).json({ error: 'Make another exam primary before archiving this one' });
  if (typeof archived === 'boolean') ex.archived = archived;
  if (primary === true && !ex.archived) { await Exam.updateMany({ user: req.uid }, { primary: false }); ex.primary = true; }
  await ex.save();
  if (typeof archived === 'boolean') await logActivity(req.uid,archived?'EXAM_ARCHIVED':'EXAM_RESTORED',{name:ex.name},ex._id);
  res.json({ ok: true });
}));
app.delete('/api/exams/:id', auth, ah(async (req, res) => {
  const ex = await mine(req, res); if (!ex) return;
  await logActivity(req.uid,'EXAM_DELETED',{name:ex.name},ex._id);
  await ex.deleteOne();
  if (ex.primary) { const next = await Exam.findOne({ user: req.uid, archived: false }).sort({ createdAt: 1 }); if (next) { next.primary = true; await next.save(); } }
  res.json({ ok: true });
}));


// ---- exam-scoped intelligent backlog / study recovery
const cryptoId = () => crypto.randomUUID();
const dateOnly = validDateOnly;
const localToday = utcToday;
const arr = (v) => Array.isArray(v) ? v : [];
const ensureStudyData = (data, examId = null) => {
  let migrated = false;
  data.backlogItems = arr(data.backlogItems);
  data.studyTasks = arr(data.studyTasks);
  data.calendarEvents = arr(data.calendarEvents);
  data.progressEvents = arr(data.progressEvents);
  data.progressSnapshots = arr(data.progressSnapshots);
  // Backward-compatible one-way import of the legacy string backlog. Keep data.b untouched.
  arr(data.b).forEach((legacyTopic, index) => {
    if (typeof legacyTopic !== 'string' || !legacyTopic.trim()) return;
    if (data.backlogItems.some(item => item.legacySourceIndex === index)) return;
    data.backlogItems.push({
      id: cryptoId(), examId: examId ? String(examId) : null, source:'legacy-import', legacySourceIndex:index, topic:legacyTopic.slice(0,240),
      subject:'Uncategorised', description:'', priority:'Medium', estimatedHours:1,
      reason:'Imported from your existing ExamTracker backlog', topicId:null,
      topicCompleted:false, status:'Pending', createdAt:null, createdAtUnavailable:true, importedAt:new Date().toISOString(),
      attempts:[], activeAttemptId:null
    });
    migrated = true;
  });
  if (examId) for (const item of data.backlogItems) if (!item.examId) { item.examId = String(examId); migrated = true; }
  return migrated;
};
const rebuildSnapshot = (data, date) => {
  const events = data.progressEvents.filter(x => x.date === date);
  const snapshot = {
    date,
    tasksScheduled: events.filter(x => x.type === 'scheduled').length,
    tasksCompleted: events.filter(x => x.type === 'completed').length,
    tasksMissed: events.filter(x => x.type === 'missed' || x.type === 'missed_detected').length,
    tasksCancelled: events.filter(x => x.type === 'cancelled').length,
    backlogAdded: events.filter(x => x.type === 'backlog_added').length,
    backlogRecovered: events.filter(x => x.type === 'completed' && x.recovered === true).length,
    studyHoursPlanned: events.filter(x => x.type === 'scheduled').reduce((n,x)=>n+(Number(x.hours)||0),0),
    studyHoursActual: events.filter(x => x.type === 'completed').reduce((n,x)=>n+(Number(x.actualHours)||0),0),
    syllabusTopicsCompleted: events.filter(x => x.type === 'syllabus_completed').length,
    updatedAt: new Date().toISOString()
  };
  const at = data.progressSnapshots.findIndex(x => x.date === date);
  if (at < 0) data.progressSnapshots.push(snapshot); else data.progressSnapshots[at] = snapshot;
};
const recordProgress = (data, type, date, fields = {}) => {
  data.progressEvents.push({ id: cryptoId(), type, date, createdAt: new Date().toISOString(), ...fields });
  rebuildSnapshot(data,date);
};
const syllabusTopics = (data) => {
  const out = [];
  if (Array.isArray(data.sy)) {
    data.sy.forEach((subject, si) =>
      arr(subject.topics).forEach(topic => out.push({ id: topic.id, subject: subject.name, name: topic.t, completed: !!topic.d, subjectIndex: si }))
    );
  } else if (!data.plan) {
    BUILTIN_SYLLABUS.forEach((subject, si) =>
      subject[2].forEach((name, ti) => out.push({ id: `gate-${si}-${ti}`, subject: subject[0], name, completed: !!(data.s || {})[`${si}-${ti}`], subjectIndex: si }))
    );
  }
  return out;
};
const reconcileMissed = (data, today, userId=null, examId=null) => {
  ensureStudyData(data, examId);
  let changed = false;
  for (const task of data.studyTasks) {
    const item = markMissedForRecovery(data, task, today);
    if (!item) continue;
    // The original task, attempt, calendar event and past snapshot stay frozen.
    // Record only the detection on today's progress ledger.
    recordProgress(data, 'missed_detected', today, { backlogId: item.id, taskId: task.id, scheduledDate: task.scheduledDate, hours: Number(task.estimatedHours)||0 });
    if(userId) logActivity(userId,'TASK_MISSED',{topic:item.topic,scheduledDate:task.scheduledDate,detectedAt:today},examId,task.id);
    changed = true;
  }
  return changed;
};
const getOwnedExam = async (req,res) => {
  if (!mongoose.isValidObjectId(req.params.id)) { res.status(400).json({error:'Bad exam id'}); return null; }
  const ex = await Exam.findOne({ _id:req.params.id, user:req.uid });
  if (!ex) res.status(404).json({error:'Exam not found'});
  return ex;
};
const saveStudyData = async (ex, data, res) => {
  ex.data = data; ex.markModified('data');
  try { await ex.save(); return true; }
  catch (e) {
    if (e.name === 'VersionError') { res.status(409).json({error:'This exam changed in another request. Refresh and try again.'}); return false; }
    throw e;
  }
};
const validBacklog = (b) => isObj(b) && typeof b.topic === 'string' && b.topic.trim().length > 0 &&
  b.topic.length <= 240 && typeof b.subject === 'string' && b.subject.trim().length > 0 &&
  b.subject.length <= 100 && ['High','Medium','Low'].includes(b.priority) &&
  Number.isFinite(Number(b.estimatedHours)) && Number(b.estimatedHours) > 0 && Number(b.estimatedHours) <= 24;

app.get('/api/exams/:id/backlog', auth, ah(async (req,res) => {
  const ex = await getOwnedExam(req,res); if (!ex) return;
  const data = ex.data || {};
  const migrated = ensureStudyData(data, ex._id);
  const today = localToday();
  const reconciled = reconcileMissed(data,today,req.uid,ex._id);
  if (migrated || reconciled) if (!await saveStudyData(ex,data,res)) return;
  res.json({
    items:data.backlogItems, tasks:data.studyTasks, calendarEvents:data.calendarEvents, missedTaskIds:data.missedTaskIds||[],
    snapshots:data.progressSnapshots, topics:syllabusTopics(data)
  });
}));

app.post('/api/exams/:id/backlog', auth, ah(async (req,res) => {
  const ex = await getOwnedExam(req,res); if (!ex) return;
  const b = req.body || {};
  if (!validBacklog(b)) return res.status(400).json({error:'Enter a topic, subject, valid priority and an estimate between 0 and 24 hours.'});
  const data = ex.data || {}; ensureStudyData(data, ex._id);
  const requestId = typeof b.requestId === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(b.requestId) ? b.requestId : null;
  if (requestId) { const existing = data.backlogItems.find(x => x.requestId === requestId); if (existing) return res.json({ item: existing, topics: syllabusTopics(data), idempotent: true }); }
  const topics = syllabusTopics(data);
  const norm = value => String(value||'').toLocaleLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const linked = b.topicId ? topics.find(t => t.id === b.topicId) :
    topics.find(t => norm(t.name) === norm(b.topic) && norm(t.subject) === norm(b.subject));
  if (b.topicId && !linked) return res.status(400).json({error:'The selected syllabus topic no longer exists. Refresh and select it again.'});
  const item = {
    id:cryptoId(), examId:String(ex._id), requestId, source:'manual', topic:b.topic.trim(), subject:(linked?.subject || b.subject).trim(),
    description:typeof b.description==='string'?b.description.slice(0,1000):'',
    priority:b.priority, estimatedHours:Number(b.estimatedHours),
    reason:typeof b.reason==='string'?b.reason.slice(0,500):'',
    topicId:linked?.id || null, topicCompleted:linked?.completed || false,
    status:'Pending', createdAt:new Date().toISOString(), attempts:[], activeAttemptId:null
  };
  data.backlogItems.push(item);
  recordProgress(data,'backlog_added',localToday(),{backlogId:item.id});
  if (!await saveStudyData(ex,data,res)) return;
  await logActivity(req.uid,'BACKLOG_ADDED',{topic:item.topic,priority:item.priority},ex._id,item.id);
  res.status(201).json({item,topics});
}));

app.patch('/api/exams/:id/backlog/:itemId', auth, ah(async (req,res) => {
  const ex = await getOwnedExam(req,res); if (!ex) return;
  const data = ex.data || {}; ensureStudyData(data, ex._id);
  const item = data.backlogItems.find(x=>x.id===req.params.itemId);
  if (!item) return res.status(404).json({error:'Backlog item not found'});
  const b=req.body||{};
  if (b.action==='archive') item.status='Archived';
  else if (b.action==='edit') {
    if (typeof b.topic==='string' && b.topic.trim() && b.topic.length<=240) item.topic=b.topic.trim();
    if (typeof b.subject==='string' && b.subject.trim() && b.subject.length<=100) item.subject=b.subject.trim();
    if (typeof b.description==='string') item.description=b.description.slice(0,1000);
    if (['High','Medium','Low'].includes(b.priority)) item.priority=b.priority;
    if (Number.isFinite(Number(b.estimatedHours)) && Number(b.estimatedHours)>0 && Number(b.estimatedHours)<=24) item.estimatedHours=Number(b.estimatedHours);
    if (typeof b.reason==='string') item.reason=b.reason.slice(0,500);
    if (b.topicId === null) { item.topicId=null; item.topicCompleted=false; }
    else if (typeof b.topicId==='string') {
      const topic=syllabusTopics(data).find(t=>t.id===b.topicId);
      if (!topic) return res.status(400).json({error:'Selected syllabus topic was not found.'});
      item.topicId=topic.id; item.subject=topic.subject; item.topic=topic.name; item.topicCompleted=topic.completed;
    }
  } else return res.status(400).json({error:'Unsupported backlog action'});
  if (!await saveStudyData(ex,data,res)) return;
  res.json({item});
}));

app.post('/api/exams/:id/backlog/:itemId/schedule', auth, ah(async (req,res) => {
  const ex=await getOwnedExam(req,res); if(!ex)return;
  const data=ex.data||{}; ensureStudyData(data, ex._id);
  const item=data.backlogItems.find(x=>x.id===req.params.itemId);
  if(!item)return res.status(404).json({error:'Backlog item not found'});
  if(item.status==='Completed'||item.status==='Archived')return res.status(400).json({error:'This backlog item cannot be scheduled.'});
  const b=req.body||{};
  const today = localToday();
  if(!dateOnly(b.date)||b.date < today)return res.status(400).json({error:'Choose a valid date that is not in the past.'});
  if(typeof b.startTime!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.startTime))return res.status(400).json({error:'Choose a valid start time.'});
  const hours=Number(b.durationHours);
  if(!Number.isFinite(hours)||hours<=0||hours>12)return res.status(400).json({error:'Duration must be between 0 and 12 hours.'});
  const nowUtc=new Date(); const currentUtcTime=`${String(nowUtc.getUTCHours()).padStart(2,'0')}:${String(nowUtc.getUTCMinutes()).padStart(2,'0')}`;
  if (b.date===today && b.startTime < currentUtcTime)
    return res.status(400).json({error:'Choose a start time that has not already passed today (times are interpreted in UTC).'});
  reconcileMissed(data,today,req.uid,ex._id);
  const now=new Date().toISOString();
  let attempt=item.attempts.find(x=>x.id===item.activeAttemptId && x.status==='Scheduled');
  let task;
  if(attempt) {
    task=data.studyTasks.find(x=>x.id===attempt.taskId);
    if(!task)return res.status(409).json({error:'Active scheduling record is inconsistent. Refresh before retrying.'});
    if (isPastDate(task.scheduledDate, today)) return res.status(403).json({error:'This active session belongs to a locked historical date. Schedule a new recovery attempt instead.', code:'HISTORICAL_DATE_LOCKED'});
    // An identical repeat is idempotent. A changed date/time creates a new attempt
    // and retains the old task/calendar event as a cancelled historical record.
    if(task.scheduledDate!==b.date || task.startTime!==b.startTime) {
      attempt.status='Cancelled'; attempt.cancelledAt=now;
      task.status='Cancelled'; task.cancelledAt=now;
      const previousEvent=data.calendarEvents.find(x=>x.id===attempt.calendarEventId);
      if(previousEvent)previousEvent.status='Cancelled';
      const previousProgress=data.progressEvents.find(x=>x.type==='scheduled'&&x.taskId===task.id);
      if(previousProgress){previousProgress.type='cancelled';rebuildSnapshot(data,task.scheduledDate);}
      attempt=null; task=null;
    }
  }
  if(attempt) {
    task=data.studyTasks.find(x=>x.id===attempt.taskId);
    task.estimatedHours=hours; task.notes=typeof b.notes==='string'?b.notes.slice(0,500):''; item.scheduledDate=b.date; item.scheduledAt=task.createdAt;
    attempt.estimatedHours=hours; attempt.notes=task.notes;
    attempt.completesSyllabusTopic=b.completesSyllabusTopic===true;
    task.completesSyllabusTopic=attempt.completesSyllabusTopic;
    const event=data.calendarEvents.find(x=>x.id===attempt.calendarEventId);
    if(event){event.durationHours=hours;event.notes=task.notes;}
    const progressEvent=data.progressEvents.find(x=>x.type==='scheduled'&&x.taskId===task.id);
    if(progressEvent){progressEvent.hours=hours;rebuildSnapshot(data,b.date);}
  } else {
    const attemptId=cryptoId(), taskId=cryptoId(), eventId=cryptoId();
    const isRecovery = item.status === 'Recovery Required';
    const recoveryOfTaskId = isRecovery ? arr(item.recoveryTaskIds).at(-1) || null : null;
    attempt={id:attemptId,examId:String(ex._id),status:'Scheduled',scheduledDate:b.date,startTime:b.startTime,estimatedHours:hours,notes:(b.notes||'').slice(0,500),createdAt:now,taskId,calendarEventId:eventId,completesSyllabusTopic:b.completesSyllabusTopic===true,isRecovery,recoveryOfTaskId};
    item.attempts.push(attempt); item.activeAttemptId=attemptId; item.status='Scheduled';
    task={id:taskId,examId:String(ex._id),backlogId:item.id,attemptId,title:item.topic,subject:item.subject,source:'backlog-linked',type:'backlog',status:'Scheduled',scheduledDate:b.date,startTime:b.startTime,estimatedHours:hours,notes:attempt.notes,topicId:item.topicId,completesSyllabusTopic:attempt.completesSyllabusTopic,createdAt:now,isRecovery,recoveryOfTaskId};
    data.studyTasks.push(task);
    data.calendarEvents.push({id:eventId,examId:String(ex._id),taskId,backlogId:item.id,attemptId,date:b.date,startTime:b.startTime,durationHours:hours,title:item.topic,status:'Scheduled',createdAt:now});
    item.scheduledDate=b.date; item.scheduledAt=now; item.recoveryStatus=isRecovery?'In Progress':item.recoveryStatus||'Not Required';
    recordProgress(data,'scheduled',b.date,{backlogId:item.id,taskId,hours,recovered:isRecovery});
  }
  const taskWasCreated=!!(task && task.createdAt===now),calendarEventId=attempt.calendarEventId;
  if(!await saveStudyData(ex,data,res))return;
  await logActivity(req.uid,'BACKLOG_SCHEDULED',{topic:item.topic,date:b.date,status:attempt.status},ex._id,item.id);
  if(taskWasCreated)await logActivity(req.uid,'TASK_CREATED',{topic:item.topic,date:b.date},ex._id,task.id);
  res.json({item,task,calendarEvent:data.calendarEvents.find(x=>x.id===calendarEventId)});
}));

app.post('/api/exams/:id/backlog/:itemId/complete', auth, ah(async(req,res)=>{
  const ex=await getOwnedExam(req,res);if(!ex)return;
  const data=ex.data||{};ensureStudyData(data, ex._id);
  const item=data.backlogItems.find(x=>x.id===req.params.itemId);
  if(!item)return res.status(404).json({error:'Backlog item not found'});
  const today=localToday();
  reconcileMissed(data,today,req.uid,ex._id);
  const attempt=item.attempts.find(x=>x.id===item.activeAttemptId);
  if(!attempt||attempt.status!=='Scheduled')return res.status(400).json({error:'There is no active scheduled attempt to complete.'});
  const task=data.studyTasks.find(x=>x.id===attempt.taskId);
  if(!task)return res.status(409).json({error:'Linked task record is missing.'});
  if (!dateOnly(task.scheduledDate)) return res.status(409).json({error:'The linked task has no valid saved calendar date.'});
  if (isPastDate(task.scheduledDate, today)) return res.status(403).json({error:'This scheduled date is historical and locked. Create a new recovery session instead.', code:'HISTORICAL_DATE_LOCKED'});
  if (task.scheduledDate > today) return res.status(400).json({error:'A future session cannot be completed before its scheduled date.'});
  const wasRecoveryRequired=attempt.isRecovery===true || item.recoveryStatus==='In Progress' || item.status==='Recovery Required';
  const actualHours=Number(req.body?.actualHours ?? task.estimatedHours);
  if(!Number.isFinite(actualHours)||actualHours<0||actualHours>24)return res.status(400).json({error:'Actual study hours must be between 0 and 24.'});
  const now=new Date().toISOString();
  attempt.status='Completed';attempt.completedAt=now;attempt.actualHours=actualHours;
  task.status='Completed';task.completedAt=now;task.actualHours=actualHours;
  const event=data.calendarEvents.find(x=>x.id===attempt.calendarEventId);if(event)event.status='Completed';
  item.status='Completed';item.completedAt=now;item.activeAttemptId=null;if(wasRecoveryRequired){item.recoveryStatus='Recovered';item.recoveredAt=now;}
  recordProgress(data,'completed',task.scheduledDate,{backlogId:item.id,taskId:task.id,actualHours,recovered:wasRecoveryRequired});
  if(attempt.completesSyllabusTopic && item.topicId){
    let completedNow = false;
    if (Array.isArray(data.sy)) {
      const topic=data.sy.flatMap(s=>arr(s.topics)).find(t=>t.id===item.topicId);
      if(topic && !topic.d){topic.d=true;completedNow=true;}
    } else {
      const match=/^gate-(\d+)-(\d+)$/.exec(item.topicId);
      if(match){data.s=data.s||{};const key=`${match[1]}-${match[2]}`;if(!data.s[key]){data.s[key]=true;completedNow=true;}}
    }
    if(completedNow){item.topicCompleted=true;recordProgress(data,'syllabus_completed',task.scheduledDate,{topicId:item.topicId,backlogId:item.id});}
  }
  if(!await saveStudyData(ex,data,res))return;
  await logActivity(req.uid,'TASK_COMPLETED',{topic:item.topic,actualHours},ex._id,task.id);
  if(wasRecoveryRequired)await logActivity(req.uid,'BACKLOG_RECOVERED',{topic:item.topic,actualHours},ex._id,item.id);
  res.json({item,task,topics:syllabusTopics(data),snapshots:data.progressSnapshots});
}));

app.get('/api/exams/:id/tasks/:taskId', auth, ah(async(req,res)=>{
  const ex=await getOwnedExam(req,res);if(!ex)return;
  const data=ex.data||{};ensureStudyData(data, ex._id);
  const task=data.studyTasks.find(x=>x.id===req.params.taskId);
  if(!task)return res.status(404).json({error:'Task not found'});
  const item=data.backlogItems.find(x=>x.id===task.backlogId);
  res.json({task,item,missedTaskIds:data.missedTaskIds||[],attempts:(item?.attempts||[]).map(a=>(data.missedTaskIds||[]).includes(a.taskId)?{...a,displayStatus:'Missed'}:a)});
}));
app.get('/api/exams/:id/calendar/:eventId', auth, ah(async(req,res)=>{
  const ex=await getOwnedExam(req,res);if(!ex)return;
  const data=ex.data||{};ensureStudyData(data, ex._id);
  const event=data.calendarEvents.find(x=>x.id===req.params.eventId);
  if(!event)return res.status(404).json({error:'Calendar event not found'});
  const task=data.studyTasks.find(x=>x.id===event.taskId);
  const item=data.backlogItems.find(x=>x.id===event.backlogId);
  res.json({event,task,item,missedTaskIds:data.missedTaskIds||[],attempts:(item?.attempts||[]).map(a=>(data.missedTaskIds||[]).includes(a.taskId)?{...a,displayStatus:'Missed'}:a)});
}));


// ---- administrator API: every route is authenticated and role-checked
const adminApi = express.Router();
adminApi.use(auth, requireAdmin);
const utcStartOfToday = () => { const d=new Date(); d.setUTCHours(0,0,0,0); return d; };
const dateRange = (q={}) => {
  const now=new Date(), end=new Date(now), start=new Date(now);
  const range=['today','7d','30d','90d'].includes(q.range)?q.range:'30d';
  if(range==='today')start.setUTCHours(0,0,0,0); else start.setUTCDate(start.getUTCDate()-(range==='7d'?6:range==='90d'?89:29));
  if(q.start && dateOnly(q.start)) { const d=new Date(q.start+'T00:00:00.000Z'); start.setTime(d.getTime()); }
  if(q.end && dateOnly(q.end)) { const d=new Date(q.end+'T23:59:59.999Z'); end.setTime(d.getTime()); }
  if(start>end) throw new Error('Invalid date range');
  return {start,end};
};
const plannerStats = (d = {}) => {
  const days = Array.isArray(d.plan?.days) ? d.plan.days : [];
  const states = d.d && typeof d.d === 'object' ? d.d : {};
  let total = 0, completed = 0, missed = 0, recordedDays = 0;
  days.forEach((day, index) => {
    const tasks = Array.isArray(day?.t) ? day.t : [];
    const state = states[index] || {};
    const checks = Array.isArray(state.c) ? state.c : [];
    total += tasks.length + (Array.isArray(state.ex) ? state.ex.length : 0);
    completed += tasks.filter((_, i) => !!checks[i]).length;
    completed += (Array.isArray(state.ex) ? state.ex : []).filter((_, i) => !!checks[tasks.length + i]).length;
    if (state.st === 'miss') missed += tasks.length;
    if (state.c || state.st || state.n || state.ex?.length) recordedDays++;
  });
  const scoreMocks = Object.values(d.m || {}).filter(m => m && m.s !== undefined && m.s !== null && m.s !== '').length;
  const selfMocks = Array.isArray(d.x) ? d.x.filter(m => m && m.name && m.date && m.s !== undefined).length : 0;
  const snapshots = Array.isArray(d.progressSnapshots) ? d.progressSnapshots : [];
  return { total, completed, missed, recordedDays, mockResults: scoreMocks + selfMocks, snapshots: snapshots.length };
};

const examSummary = (ex) => {
  const d=ex.data||{}, subjects=Array.isArray(d.sy)?d.sy:(!d.plan?BUILTIN_SYLLABUS.map((s,si)=>({name:s[0],topics:s[2].map((t,ti)=>({t,d:!!(d.s||{})[`${si}-${ti}`]}))})):[]);
  const topics=subjects.flatMap(s=>Array.isArray(s.topics)?s.topics:[]), done=topics.filter(t=>!!t.d).length;
  const tasks=Array.isArray(d.studyTasks)?d.studyTasks:[], missedIds=new Set(Array.isArray(d.missedTaskIds)?d.missedTaskIds:[]), backlog=Array.isArray(d.backlogItems)?d.backlogItems:[];
  const planner=plannerStats(d);
  const snapshots=Array.isArray(d.progressSnapshots)?d.progressSnapshots:[];
  const mocks=Object.values(d.m||{}).filter(m=>m && m.s!==undefined && m.s!==null && m.s!=='').length + (Array.isArray(d.x)?d.x.filter(m=>m&&m.name&&m.date&&m.s!==undefined).length:0);
  const structuredCompleted=tasks.filter(t=>t.status==='Completed').length;
  const structuredPending=tasks.filter(t=>t.status==='Scheduled'&&!missedIds.has(t.id)).length;
  const structuredMissed=tasks.filter(t=>t.status==='Missed'||missedIds.has(t.id)).length;
  return {id:String(ex._id),name:ex.name,primary:!!ex.primary,archived:!!ex.archived,createdAt:ex.createdAt,updatedAt:ex.updatedAt,
    syllabus:{subjects:subjects.length,topics:topics.length,completed:done,pending:Math.max(0,topics.length-done),percent:topics.length?Math.round(done/topics.length*100):0},
    planner:{total:planner.total,completed:planner.completed,missed:planner.missed,percent:planner.total?Math.round(planner.completed/planner.total*100):0,recordedDays:planner.recordedDays},
    mocks:{recorded:mocks,snapshots:snapshots.length},
    tasks:{total:tasks.length||planner.total,completed:structuredCompleted||planner.completed,pending:structuredPending,missed:structuredMissed||planner.missed},
    backlog:{total:backlog.length,pending:backlog.filter(x=>['Pending','Recovery Required'].includes(x.status)).length,high:backlog.filter(x=>x.priority==='High'&&!['Completed','Archived'].includes(x.status)).length,scheduled:backlog.filter(x=>x.status==='Scheduled').length,recovery:backlog.filter(x=>x.status==='Recovery Required').length,completed:backlog.filter(x=>x.status==='Completed').length}};
};
adminApi.get('/overview',ah(async(req,res)=>{
  const {start,end}=dateRange(req.query), [totalUsers, newUsers, activeUsers, totalExams, taskAgg, backlogAgg, activityAgg, regAgg, activeAgg, plannerTaskCompletions] = await Promise.all([
    User.countDocuments({}), User.countDocuments({createdAt:{$gte:start,$lte:end}}), ActivityLog.distinct('userId',{at:{$gte:utcStartOfToday()},type:'USER_LOGIN'}).then(x=>x.length), Exam.countDocuments({}),
    Exam.aggregate([{$project:{tasks:{$cond:[{$isArray:'$data.studyTasks'},'$data.studyTasks',[]]},missedIds:{$cond:[{$isArray:'$data.missedTaskIds'},'$data.missedTaskIds',[]]}}},{$unwind:'$tasks'},{$group:{_id:{$cond:[{$in:['$tasks.id','$missedIds']},'Missed','$tasks.status']},count:{$sum:1}}}]),
    Exam.aggregate([{$project:{items:{$cond:[{$isArray:'$data.backlogItems'},'$data.backlogItems',[]]}}},{$unwind:'$items'},{$group:{_id:'$items.status',count:{$sum:1}}}]),
    ActivityLog.countDocuments({at:{$gte:start,$lte:end}}),
    User.aggregate([{$match:{createdAt:{$gte:start,$lte:end}}},{$group:{_id:{$dateToString:{format:'%Y-%m-%d',date:'$createdAt'}},count:{$sum:1}}},{$sort:{_id:1}}]),
    ActivityLog.aggregate([{$match:{at:{$gte:start,$lte:end},type:{$in:['USER_LOGIN','TASK_COMPLETED','BACKLOG_ADDED','EXAM_CREATED']}}},{$group:{_id:{$dateToString:{format:'%Y-%m-%d',date:'$at'}},users:{$addToSet:'$userId'},events:{$sum:1}}},{$project:{_id:1,activeUsers:{$size:'$users'},events:1}},{$sort:{_id:1}}]),
    ActivityLog.countDocuments({type:'TASK_COMPLETED',recordId:/^planner-/})
  ]);
  const taskCount=Object.fromEntries(taskAgg.map(x=>[x._id,x.count])), backlogCount=Object.fromEntries(backlogAgg.map(x=>[x._id,x.count]));
  const builtinTopicCount=BUILTIN_SYLLABUS.reduce((n,s)=>n+s[2].length,0);
  const [syllabusTotals,taskTrendRows,plannerTrendRows,backlogTrendRows,weeklyActive,studyTrendRows] = await Promise.all([
    Exam.aggregate([{$project:{sy:'$data.sy',plan:'$data.plan',s:'$data.s'}},{$project:{custom:{$isArray:'$sy'},hasPlan:{$ne:[{$ifNull:['$plan',null]},null]},topics:{$reduce:{input:{$cond:[{$isArray:'$sy'},'$sy',[]]},initialValue:[],in:{$concatArrays:['$$value',{$cond:[{$isArray:'$$this.topics'},'$$this.topics',[]]}]}}},gateDone:{$size:{$filter:{input:{$objectToArray:{$ifNull:['$s',{}]}},as:'kv',cond:{$eq:['$$kv.v',true]}}}}}},{$group:{_id:null,total:{$sum:{$cond:['$custom',{$size:'$topics'},{$cond:['$hasPlan',0,builtinTopicCount]}]}},done:{$sum:{$cond:['$custom',{$size:{$filter:{input:'$topics',as:'t',cond:{$eq:['$$t.d',true]}}}},{$cond:['$hasPlan',0,'$gateDone']}]}}}}]),
    Exam.aggregate([{$project:{events:{$cond:[{$isArray:'$data.progressEvents'},'$data.progressEvents',[]]}}},{$unwind:'$events'},{$match:{'events.type':'completed','events.date':{$gte:start.toISOString().slice(0,10),$lte:end.toISOString().slice(0,10)}}},{$group:{_id:'$events.date',value:{$sum:1}}},{$sort:{_id:1}}]),
    ActivityLog.aggregate([{$match:{type:'TASK_COMPLETED',recordId:/^planner-/,at:{$gte:start,$lte:end}}},{$group:{_id:{$dateToString:{format:'%Y-%m-%d',date:'$at'}},value:{$sum:1}}},{$sort:{_id:1}}]),
    Exam.aggregate([{$project:{events:{$cond:[{$isArray:'$data.progressEvents'},'$data.progressEvents',[]]}}},{$unwind:'$events'},{$match:{'events.type':{$in:['backlog_added','completed','missed_detected']},'events.date':{$gte:start.toISOString().slice(0,10),$lte:end.toISOString().slice(0,10)}}},{$group:{_id:'$events.date',added:{$sum:{$cond:[{$eq:['$events.type','backlog_added']},1,0]}},recovered:{$sum:{$cond:[{$and:[{$eq:['$events.type','completed']},{$eq:['$events.recovered',true]}]},1,0]}},missed:{$sum:{$cond:[{$eq:['$events.type','missed_detected']},1,0]}}}},{$sort:{_id:1}}]),
    ActivityLog.aggregate([{$match:{at:{$gte:start,$lte:end},type:{$in:['USER_LOGIN','TASK_COMPLETED','BACKLOG_ADDED']}}},{$group:{_id:{$dateToString:{format:'%G-W%V',date:'$at'}},users:{$addToSet:'$userId'}}},{$project:{week:'$_id',users:{$size:'$users'}}},{$sort:{week:1}}]),
    Exam.aggregate([{$project:{snapshots:{$cond:[{$isArray:'$data.progressSnapshots'},'$data.progressSnapshots',[]]}}},{$unwind:'$snapshots'},{$match:{'snapshots.date':{$gte:start.toISOString().slice(0,10),$lte:end.toISOString().slice(0,10)}}},{$group:{_id:'$snapshots.date',planned:{$sum:{$ifNull:['$snapshots.studyHoursPlanned',0]}},actual:{$sum:{$ifNull:['$snapshots.studyHoursActual',0]}},completed:{$sum:{$ifNull:['$snapshots.tasksCompleted',0]}}}},{$sort:{_id:1}}])
  ]);
  const done=syllabusTotals[0]?.done||0,total=syllabusTotals[0]?.total||0;
  const taskTrendMap=new Map();for(const row of [...taskTrendRows,...plannerTrendRows])taskTrendMap.set(row._id,(taskTrendMap.get(row._id)||0)+row.value);
  const mergedTaskTrend=[...taskTrendMap.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([date,value])=>({date,value}));
  await logAdmin(req.uid,'OVERVIEW_VIEWED',null,null,{range:req.query.range||'30d'});
  res.json({totals:{users:totalUsers,activeToday:activeUsers,newRegistrations:newUsers,exams:totalExams,tasksCompleted:(taskCount.Completed||0)+plannerTaskCompletions,tasksPending:taskCount.Scheduled||0,backlogItems:Object.values(backlogCount).reduce((a,b)=>a+b,0),backlogPending:(backlogCount.Pending||0)+(backlogCount['Recovery Required']||0),averageSyllabusCompletion:total?Math.round(done/total*100):0,activityEvents:activityAgg},charts:{registrations:regAgg.map(x=>({date:x._id,value:x.count})),active:activeAgg.map(x=>({date:x._id,users:x.activeUsers,events:x.events})),taskCompletions:mergedTaskTrend,weeklyActive:weeklyActive.map(x=>({week:x.week,users:x.users})),studyHours:studyTrendRows.map(x=>({date:x._id,planned:Number(x.planned.toFixed(1)),actual:Number(x.actual.toFixed(1)),completed:x.completed})),backlogTrend:backlogTrendRows.map(x=>({date:x._id,added:x.added,recovered:x.recovered,missed:x.missed})),backlog:Object.entries(backlogCount).map(([status,value])=>({status,value}))},range:{start,end}});
}));
adminApi.get('/users',ah(async(req,res)=>{
  const page=Math.max(1,Math.min(100000,Number.parseInt(req.query.page||'1',10)||1)), limit=Math.max(1,Math.min(50,Number.parseInt(req.query.limit||'20',10)||20));
  const q=String(req.query.q||'').trim().slice(0,100).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'), status=['ACTIVE','SUSPENDED'].includes(req.query.status)?req.query.status:null;
  const sortKey=['createdAt','lastLoginAt','progress'].includes(req.query.sort)?req.query.sort:'createdAt', dir=req.query.order==='asc'?1:-1;
  const clauses=[]; if(status==='ACTIVE')clauses.push({$or:[{status:'ACTIVE'},{status:{$exists:false}}]}); else if(status)clauses.push({status}); if(q)clauses.push({$or:[{name:{$regex:q,$options:'i'}},{email:{$regex:q,$options:'i'}}]}); const filter=clauses.length?{$and:clauses}:{};
  const total=await User.countDocuments(filter), builtinTopicCount=BUILTIN_SYLLABUS.reduce((n,s)=>n+s[2].length,0);
  const statsPipeline=[
    {$match:{$expr:{$eq:['$user','$$owner']}}},
    {$project:{custom:{$isArray:'$data.sy'},sy:{$cond:[{$isArray:'$data.sy'},'$data.sy',[]]},plan:'$data.plan',gateDone:{$size:{$filter:{input:{$objectToArray:{$ifNull:['$data.s',{}]}},as:'kv',cond:{$eq:['$$kv.v',true]}}}},tasks:{$cond:[{$isArray:'$data.studyTasks'},'$data.studyTasks',[]]},backlog:{$cond:[{$isArray:'$data.backlogItems'},'$data.backlogItems',[]]}}},
    {$addFields:{topicCount:{$cond:['$custom',{$sum:{$map:{input:'$sy',as:'subject',in:{$size:{$ifNull:['$$subject.topics',[]]}}}}},{$cond:[{$eq:[{$ifNull:['$plan',null]},null]},builtinTopicCount,0]}]},doneCount:{$cond:['$custom',{$sum:{$map:{input:'$sy',as:'subject',in:{$size:{$filter:{input:{$ifNull:['$$subject.topics',[]]},as:'topic',cond:{$eq:['$$topic.d',true]}}}}}}},{$cond:[{$eq:[{$ifNull:['$plan',null]},null]},'$gateDone',0]}]}}},
    {$group:{_id:null,examCount:{$sum:1},topics:{$sum:'$topicCount'},done:{$sum:'$doneCount'},completedTasks:{$sum:{$size:{$filter:{input:'$tasks',as:'task',cond:{$eq:['$$task.status','Completed']}}}}},pendingBacklog:{$sum:{$size:{$filter:{input:'$backlog',as:'item',cond:{$in:['$$item.status',['Pending','Recovery Required']]}}}}}}}
  ];
  const pipeline=[{$match:filter}];
  const loginHistoryLookup = [
    {$lookup:{from:ActivityLog.collection.name,let:{owner:'$_id'},pipeline:[
      {$match:{$expr:{$and:[{$eq:['$userId','$$owner']},{$eq:['$type','USER_LOGIN']}]}}},
      {$sort:{at:-1}},{$limit:1},{$project:{_id:0,at:1}}
    ],as:'_latestLogin'}},
    {$addFields:{lastLoginAt:{$ifNull:['$lastLoginAt',{$arrayElemAt:['$_latestLogin.at',0]}]}}}
  ];
  if(sortKey==='lastLoginAt')pipeline.push(...loginHistoryLookup);
  // Registration/activity sorts page users before looking up their exam stats.
  // Progress sort must compute the aggregate metric before pagination to be globally correct.
  if(sortKey!=='progress')pipeline.push({$sort:{[sortKey]:dir,_id:1}},{$skip:(page-1)*limit},{$limit:limit});
  if(sortKey!=='lastLoginAt')pipeline.push(...loginHistoryLookup);
  pipeline.push({$lookup:{from:Exam.collection.name,let:{owner:'$_id'},pipeline:statsPipeline,as:'examStats'}},{$addFields:{_stats:{$ifNull:[{$arrayElemAt:['$examStats',0]},{examCount:0,topics:0,done:0,completedTasks:0,pendingBacklog:0}]}}},{$addFields:{progress:{$cond:[{$gt:['$_stats.topics',0]},{$round:[{$multiply:[{$divide:['$_stats.done','$_stats.topics']},100]},0]},0]}}});
  if(sortKey==='progress')pipeline.push({$sort:{progress:dir,createdAt:-1}},{$skip:(page-1)*limit},{$limit:limit});
  pipeline.push({$project:{name:1,email:1,role:1,status:1,createdAt:1,updatedAt:1,lastLoginAt:1,stats:{exams:'$_stats.examCount',progress:'$progress',completedTasks:'$_stats.completedTasks',pendingBacklog:'$_stats.pendingBacklog'}}});
  const rows=await User.aggregate(pipeline);
  const pageIds=rows.map(u=>u._id);
  const pageExams=pageIds.length?await Exam.find({user:{$in:pageIds}}).select('user name data').lean():[];
  const summariesByUser=new Map();
  for(const ex of pageExams){
    const key=String(ex.user),list=summariesByUser.get(key)||[];
    list.push(examSummary(ex));summariesByUser.set(key,list);
  }
  await logAdmin(req.uid,'USER_DIRECTORY_VIEWED',null,null,{page,limit,status:status||'ALL',sort:sortKey});
  res.json({users:rows.map(u=>{
    const summaries=summariesByUser.get(String(u._id))||[],plannerTotal=summaries.reduce((n,x)=>n+(x.planner?.total||0),0),plannerDone=summaries.reduce((n,x)=>n+(x.planner?.completed||0),0);
    const mockCount=summaries.reduce((n,x)=>n+(x.mocks?.recorded||0),0);
    const stats={...u.stats};
    if(!stats.progress&&plannerTotal)stats.progress=Math.round(plannerDone/plannerTotal*100);
    if(!stats.completedTasks&&plannerDone)stats.completedTasks=plannerDone;
    stats.plannerTasks=plannerTotal;stats.mocks=mockCount;
    return {...safeUser(u),stats};
  }),pagination:{page,limit,total,pages:Math.ceil(total/limit)}});
}));
adminApi.get('/users/:userId',ah(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.userId))return res.status(400).json({error:'Invalid user id'});
  const u=await User.findById(req.params.userId).select('name email role status createdAt updatedAt lastLoginAt').lean();if(!u)return res.status(404).json({error:'User not found'});
  const [exams,lastLoginEvent]=await Promise.all([
    Exam.find({user:u._id}).select('name primary archived createdAt updatedAt data').lean(),
    ActivityLog.findOne({userId:u._id,type:'USER_LOGIN'}).sort({at:-1}).select('at').lean()
  ]);
  const summaries=exams.map(examSummary),userPayload=safeUser(u);
  if(!userPayload.lastLoginAt&&lastLoginEvent?.at)userPayload.lastLoginAt=lastLoginEvent.at;
  await logAdmin(req.uid,'USER_PROFILE_VIEWED',u._id,null,{});
  res.json({user:userPayload,exams:summaries,totals:{exams:summaries.length,syllabusTopics:summaries.reduce((a,x)=>a+x.syllabus.topics,0),syllabusCompleted:summaries.reduce((a,x)=>a+x.syllabus.completed,0),tasksCompleted:summaries.reduce((a,x)=>a+x.tasks.completed,0),backlogPending:summaries.reduce((a,x)=>a+x.backlog.pending,0),backlogHigh:summaries.reduce((a,x)=>a+x.backlog.high,0),backlogScheduled:summaries.reduce((a,x)=>a+x.backlog.scheduled,0),backlogRecovery:summaries.reduce((a,x)=>a+x.backlog.recovery,0),backlogCompleted:summaries.reduce((a,x)=>a+x.backlog.completed,0)}});
}));
adminApi.get('/users/:userId/exams',ah(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.userId))return res.status(400).json({error:'Invalid user id'});
  const u=await User.findById(req.params.userId).select('_id');if(!u)return res.status(404).json({error:'User not found'});
  const exams=await Exam.find({user:u._id}).select('name primary archived createdAt updatedAt data').lean();
  await logAdmin(req.uid,'USER_EXAMS_VIEWED',u._id,null,{});
  res.json({exams:exams.map(examSummary)});
}));
adminApi.get('/users/:userId/exams/:examId',ah(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.userId)||!mongoose.isValidObjectId(req.params.examId))return res.status(400).json({error:'Invalid id'});
  const [u,ex]=await Promise.all([User.findById(req.params.userId).select('_id'),Exam.findOne({_id:req.params.examId,user:req.params.userId}).lean()]);
  if(!u)return res.status(404).json({error:'User not found'});if(!ex)return res.status(404).json({error:'Exam not found'});
  await logAdmin(req.uid,'USER_DASHBOARD_INSPECTED',u._id,ex._id,{readOnly:true});
  const d=ex.data||{};const subjects=Array.isArray(d.sy)?d.sy:(!d.plan?BUILTIN_SYLLABUS.map((s,si)=>({name:s[0],topics:s[2].map((t,ti)=>({id:`gate-${si}-${ti}`,t,d:!!(d.s||{})[`${si}-${ti}`]}))})):[]);
  res.json({exam:{id:String(ex._id),name:ex.name,primary:ex.primary,archived:ex.archived,createdAt:ex.createdAt},summary:examSummary(ex),dashboard:{
    // Original engine field names are retained for the read-only dashboard renderer.
    sy:d.sy, s:d.s||{}, plan:d.plan||null, d:d.d||{}, m:d.m||{}, wg:d.wg||[], b:d.b||[], x:d.x||[],
    studyTasks:d.studyTasks||[], plannerTaskRecords:d.plannerTaskRecords||[], missedTaskIds:d.missedTaskIds||[], calendarEvents:d.calendarEvents||[], progressSnapshots:d.progressSnapshots||[], progressEvents:d.progressEvents||[],
    // Named aliases power the detailed inspection panels.
    subjects, days:d.d||{}, mocks:d.m||{}, weightage:d.wg||[], backlogItems:d.backlogItems||[], tasks:d.studyTasks||[], plannerTaskRecords:d.plannerTaskRecords||[], missedTaskIds:d.missedTaskIds||[], snapshots:d.progressSnapshots||[], notes:d.x||[]
  }});
}));
adminApi.get('/users/:userId/analytics',ah(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.userId))return res.status(400).json({error:'Invalid user id'});
  const u=await User.findById(req.params.userId).select('_id');if(!u)return res.status(404).json({error:'User not found'});
  const {start,end}=dateRange(req.query),filter={user:u._id};if(req.query.examId){if(!mongoose.isValidObjectId(req.query.examId))return res.status(400).json({error:'Invalid exam id'});filter._id=req.query.examId;}
  const activityExamFilter=req.query.examId?new mongoose.Types.ObjectId(req.query.examId):{$ne:null};
  const [exams,syllabusActivity,plannerTaskActivity]=await Promise.all([
    Exam.find(filter).select('data.plan data.d data.m data.x data.progressSnapshots').lean(),
    ActivityLog.aggregate([{$match:{userId:u._id,examId:activityExamFilter,type:'SYLLABUS_TOPIC_COMPLETED',at:{$gte:start,$lte:end}}},{$group:{_id:{$dateToString:{format:'%Y-%m-%d',date:'$at'}},count:{$sum:1}}}]),
    ActivityLog.aggregate([{$match:{userId:u._id,examId:activityExamFilter,type:'TASK_COMPLETED',recordId:/^planner-/,at:{$gte:start,$lte:end}}},{$group:{_id:{$dateToString:{format:'%Y-%m-%d',date:'$at'}},count:{$sum:1}}}])
  ]);
  const daily=new Map();
  const addDaily=(date)=>{const v=daily.get(date)||{date,completed:0,missed:0,planned:0,actual:0,syllabusCompleted:0};daily.set(date,v);return v;};
  for(const ex of exams){
    const data=ex.data||{};
    for(const snap of (data.progressSnapshots||[])){
      if(snap.date<start.toISOString().slice(0,10)||snap.date>end.toISOString().slice(0,10))continue;
      const v=addDaily(snap.date);v.completed=Math.max(v.completed,snap.tasksCompleted||0);v.missed=Math.max(v.missed,snap.tasksMissed||0);v.planned+=snap.studyHoursPlanned||0;v.actual+=snap.studyHoursActual||0;v.syllabusCompleted=Math.max(v.syllabusCompleted,snap.syllabusTopicsCompleted||0);
    }
    const planDays=Array.isArray(data.plan?.days)?data.plan.days:[];
    const states=data.d&&typeof data.d==='object'?data.d:{};
    if(data.plan?.start&&/^\d{4}-\d{2}-\d{2}$/.test(data.plan.start)){
      const startDate=new Date(data.plan.start+'T12:00:00');
      planDays.forEach((day,index)=>{
        const dateObj=new Date(startDate);dateObj.setDate(startDate.getDate()+index);
        const date=dateObj.getFullYear()+'-'+String(dateObj.getMonth()+1).padStart(2,'0')+'-'+String(dateObj.getDate()).padStart(2,'0');
        if(date<start.toISOString().slice(0,10)||date>end.toISOString().slice(0,10))return;
        const tasks=Array.isArray(day?.t)?day.t:[],state=states[index]||{},checks=Array.isArray(state.c)?state.c:[];
        const completed=tasks.filter((_,i)=>!!checks[i]).length+(Array.isArray(state.ex)?state.ex.filter((_,i)=>!!checks[tasks.length+i]).length:0);
        const v=addDaily(date);v.completed=Math.max(v.completed,completed);if(state.st==='miss')v.missed=Math.max(v.missed,tasks.length);
      });
    }
  }
  for(const event of syllabusActivity){const v=daily.get(event._id)||{date:event._id,completed:0,missed:0,planned:0,actual:0,syllabusCompleted:0};v.syllabusCompleted+=event.count;daily.set(event._id,v);}
  for(const event of plannerTaskActivity){const v=daily.get(event._id)||{date:event._id,completed:0,missed:0,planned:0,actual:0,syllabusCompleted:0};v.completed+=event.count;daily.set(event._id,v);}
  const days=[...daily.values()].sort((a,b)=>a.date.localeCompare(b.date)),weekly=new Map(),monthly=new Map();for(const x of days){const d=new Date(x.date+'T12:00:00Z'),monday=new Date(d);monday.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));const wk=monday.toISOString().slice(0,10),mo=x.date.slice(0,7);for(const [map,key] of [[weekly,wk],[monthly,mo]]){const v=map.get(key)||{period:key,completed:0,missed:0,planned:0,actual:0,syllabusCompleted:0};for(const k of ['completed','missed','planned','actual','syllabusCompleted'])v[k]+=x[k];map.set(key,v);}}
  await logAdmin(req.uid,'USER_ANALYTICS_VIEWED',u._id,req.query.examId||null,{range:req.query.range||'30d'});
  res.json({daily:days,weekly:[...weekly.values()],monthly:[...monthly.values()]});
}));
adminApi.get('/users/:userId/activity',ah(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.userId))return res.status(400).json({error:'Invalid user id'});
  const u=await User.findById(req.params.userId).select('_id');if(!u)return res.status(404).json({error:'User not found'});
  const {start,end}=dateRange(req.query), page=Math.max(1,Number.parseInt(req.query.page||'1',10)||1),limit=Math.max(1,Math.min(100,Number.parseInt(req.query.limit||'30',10)||30));
  const filter={userId:u._id,at:{$gte:start,$lte:end}};if(req.query.type)filter.type=String(req.query.type).slice(0,60);if(req.query.examId){if(!mongoose.isValidObjectId(req.query.examId))return res.status(400).json({error:'Invalid exam id'});filter.examId=req.query.examId;}
  const [events,total]=await Promise.all([ActivityLog.find(filter).sort({at:-1}).skip((page-1)*limit).limit(limit).lean(),ActivityLog.countDocuments(filter)]);
  await logAdmin(req.uid,'USER_ACTIVITY_VIEWED',u._id,null,{page,range:req.query.range||'30d'});
  res.json({events,pagination:{page,limit,total,pages:Math.ceil(total/limit)}});
}));
adminApi.get('/activity',ah(async(req,res)=>{
  const {start,end}=dateRange(req.query),page=Math.max(1,Number.parseInt(req.query.page||'1',10)||1),limit=Math.max(1,Math.min(100,Number.parseInt(req.query.limit||'30',10)||30));
  const filter={at:{$gte:start,$lte:end}};if(req.query.userId){if(!mongoose.isValidObjectId(req.query.userId))return res.status(400).json({error:'Invalid user id'});filter.userId=req.query.userId;}if(req.query.type)filter.type=String(req.query.type).slice(0,60);if(req.query.examId){if(!mongoose.isValidObjectId(req.query.examId))return res.status(400).json({error:'Invalid exam id'});filter.examId=req.query.examId;}
  const [events,total]=await Promise.all([ActivityLog.find(filter).sort({at:-1}).skip((page-1)*limit).limit(limit).populate('userId','name email').lean(),ActivityLog.countDocuments(filter)]);
  await logAdmin(req.uid,'PLATFORM_ACTIVITY_VIEWED',null,null,{page,range:req.query.range||'30d'});
  res.json({events:events.map(e=>({...e,user:e.userId?{name:e.userId.name,email:e.userId.email}:null,userId:e.userId?._id||e.userId})),pagination:{page,limit,total,pages:Math.ceil(total/limit)}});
}));
adminApi.get('/analytics',ah(async(req,res)=>{
  const {start,end}=dateRange(req.query); await logAdmin(req.uid,'PLATFORM_ANALYTICS_VIEWED',null,null,{start:start.toISOString(),end:end.toISOString()});const [activity,examCount]=await Promise.all([ActivityLog.aggregate([{$match:{at:{$gte:start,$lte:end}}},{$group:{_id:'$type',count:{$sum:1}}},{$sort:{count:-1}}]),Exam.countDocuments({})]);
  const subjects=await Exam.aggregate([{$project:{subjects:{$cond:[{$isArray:'$data.sy'},'$data.sy',[]]}}},{$unwind:'$subjects'},{$project:{subject:'$subjects.name',topics:{$cond:[{$isArray:'$subjects.topics'},'$subjects.topics',[]]}}},{$unwind:'$topics'},{$group:{_id:'$subject',total:{$sum:1},completed:{$sum:{$cond:[{$eq:['$topics.d',true]},1,0]}}}},{$sort:{total:-1}}]);
  const subjectMap=new Map(subjects.map(v=>[v._id,{subject:v._id,total:v.total,completed:v.completed}]));
  // Include built-in GATE subjects too; only the compact completion map is read from those exams.
  const gateDocs=await Exam.find({'data.sy':{$exists:false},'data.plan':null}).select('data.s').lean();
  for(const [si,subject] of BUILTIN_SYLLABUS.entries()){let doneCount=0;for(const ex of gateDocs)for(let ti=0;ti<subject[2].length;ti++)if(ex.data?.s?.[`${si}-${ti}`])doneCount++;const prior=subjectMap.get(subject[0])||{subject:subject[0],total:0,completed:0};prior.total+=subject[2].length*gateDocs.length;prior.completed+=doneCount;subjectMap.set(subject[0],prior);}
  res.json({examCount,activity:activity.map(x=>({type:x._id,count:x.count})),subjects:[...subjectMap.values()].map(v=>({...v,percent:v.total?Math.round(v.completed/v.total*100):0})).sort((a,b)=>b.total-a.total).slice(0,15)});
}));
adminApi.patch('/users/:userId/status',accountActionLimit,ah(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.userId))return res.status(400).json({error:'Invalid user id'});
  const status=req.body?.status;if(!['ACTIVE','SUSPENDED'].includes(status))return res.status(400).json({error:'Status must be ACTIVE or SUSPENDED.'});
  if(String(req.params.userId)===String(req.uid))return res.status(400).json({error:'You cannot suspend your own administrator account.'});
  const u=await User.findById(req.params.userId);if(!u)return res.status(404).json({error:'User not found'});
  if(u.role==='ADMIN')return res.status(403).json({error:'Administrator accounts cannot be changed here.'});
  const previous=u.status||'ACTIVE';u.status=status;await u.save();
  await logAdmin(req.uid,status==='SUSPENDED'?'USER_SUSPENDED':'USER_REACTIVATED',u._id,null,{previous,status});
  await logActivity(u._id,status==='SUSPENDED'?'ACCOUNT_SUSPENDED':'ACCOUNT_REACTIVATED',{byAdmin:String(req.uid)});
  res.json({user:safeUser(u)});
}));
adminApi.delete('/users/:userId',accountActionLimit,ah(async(req,res)=>{
  if(!mongoose.isValidObjectId(req.params.userId))return res.status(400).json({error:'Invalid user id'});
  if(req.body?.confirmation!=='DELETE')return res.status(400).json({error:'Type DELETE to confirm permanent deletion.'});
  if(typeof req.body?.currentPassword!=='string'||req.body.currentPassword.length<6)return res.status(400).json({error:'Enter your administrator password to continue.'});
  const adminUser=await User.findById(req.uid).select('hash');if(!adminUser||!(await bcrypt.compare(req.body.currentPassword,adminUser.hash)))return res.status(400).json({error:'Administrator password is incorrect.'});
  if(String(req.params.userId)===String(req.uid))return res.status(400).json({error:'You cannot delete your own administrator account.'});
  const u=await User.findById(req.params.userId);if(!u)return res.status(404).json({error:'User not found'});if(u.role==='ADMIN')return res.status(403).json({error:'Administrator accounts cannot be deleted here.'});
  const session=await mongoose.startSession();try{await session.withTransaction(async()=>{await Exam.deleteMany({user:u._id},{session});await User.deleteOne({_id:u._id},{session});});}catch(e){if(/transaction numbers are only allowed|replica set|does not support transactions|not supported/i.test(String(e.message||'')))return res.status(503).json({error:'Deletion requires MongoDB transactions. No account data was intentionally deleted.'});throw e;}finally{await session.endSession();}
  await logAdmin(req.uid,'USER_DELETED',u._id,null,{email:u.email});
  res.json({ok:true});
}));
adminApi.get('/audit',ah(async(req,res)=>{await logAdmin(req.uid,'ADMIN_AUDIT_VIEWED',null,null,{});const page=Math.max(1,Number.parseInt(req.query.page||'1',10)||1),limit=Math.max(1,Math.min(100,Number.parseInt(req.query.limit||'30',10)||30));const [events,total]=await Promise.all([AdminAudit.find({}).sort({at:-1}).skip((page-1)*limit).limit(limit).populate('adminId','name email').lean(),AdminAudit.countDocuments({})]);res.json({events:events.map(e=>({...e,admin:e.adminId?{name:e.adminId.name,email:e.adminId.email}:null,adminId:e.adminId?._id||e.adminId})),pagination:{page,limit,total,pages:Math.ceil(total/limit)}});}));
app.use('/api/admin',adminApi);

app.use('/api', (_, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Server error' }); });

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../frontend/dist');
if (fs.existsSync(dist)) { app.use(express.static(dist)); app.get('*', (_, res) => res.sendFile(path.join(dist, 'index.html'))); }

const PORT = process.env.PORT || 5000;
mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/examtracker')
  .then(() => app.listen(PORT, () => console.log('ExamTracker running on http://localhost:' + PORT)))
  .catch((e) => { console.error('MongoDB connection failed:', e.message); process.exit(1); });
