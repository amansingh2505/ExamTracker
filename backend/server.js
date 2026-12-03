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
  resetHash: String, resetExp: Date,
}, { timestamps: true }));

// One document per exam. `data` holds that exam's plan, ticks, mocks, notes and backlog, so exams never share data.
const examSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, trim: true, required: true, maxlength: 80 },
  primary: { type: Boolean, default: false },
  archived: { type: Boolean, default: false },
  data: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true, minimize: false });
examSchema.index({ user: 1, primary: 1 });
const Exam = mongoose.model('Exam', examSchema);

// ---- helpers
const ah = (fn) => (req, res, next) => fn(req, res).catch(next);
const sign = (u, remember) => jwt.sign({ id: u._id }, SECRET, { expiresIn: remember === false ? '1d' : '30d' });
const auth = async (req, res, next) => {
  try {
    const decoded = jwt.verify((req.headers.authorization || '').slice(7), SECRET);
    // A validly signed token is not sufficient after account deletion.
    const exists = await User.exists({ _id: decoded.id });
    if (!exists) return res.status(401).json({ error: 'Please log in again' });
    req.uid = decoded.id;
    next();
  } catch {
    res.status(401).json({ error: 'Please log in again' });
  }
};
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
  const { name, email, password, remember } = req.body || {};
  if (!/^\S+@\S+\.\S+$/.test(email || '') || !validPw(password)) return res.status(400).json({ error: 'Enter a valid email and a password of at least 6 characters' });
  try { const u = await User.create({ name: String(name || '').slice(0, 80), email, hash: await bcrypt.hash(password, 10) }); res.json({ token: sign(u, remember) }); }
  catch (e) { if (e.code === 11000) return res.status(409).json({ error: 'Email already registered' }); throw e; }
}));
app.post('/api/auth/login', ah(async (req, res) => {
  const { email, password, remember } = req.body || {};
  const u = await User.findOne({ email: String(email || '').toLowerCase().trim() });
  if (!u || !(await bcrypt.compare(String(password || ''), u.hash))) return res.status(401).json({ error: 'Wrong email or password' });
  res.json({ token: sign(u, remember) });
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
  const { token, password } = req.body || {};
  if (!validPw(password)) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  const u = await User.findOne({ resetHash: crypto.createHash('sha256').update(String(token || '')).digest('hex'), resetExp: { $gt: new Date() } });
  if (!u) return res.status(400).json({ error: 'Invalid or expired reset code' });
  u.hash = await bcrypt.hash(password, 10); u.resetHash = undefined; u.resetExp = undefined; await u.save();
  res.json({ message: 'Password updated. You can log in now.' });
}));
app.get('/api/me', auth, ah(async (req, res) => {
  const u = await User.findById(req.uid).select('name email'); if (!u) return res.status(401).json({ error: 'Please log in again' });
  res.json({ name: u.name || u.email.split('@')[0], email: u.email });
}));

// Change password: the authenticated user must prove knowledge of the current password.
app.post('/api/me/password', auth, accountActionLimit, ah(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!validPw(currentPassword)) return res.status(400).json({ error: 'Enter your current password.' });
  if (!validPw(newPassword)) return res.status(400).json({ error: 'New password must be between 6 and 200 characters.' });
  if (currentPassword === newPassword) return res.status(400).json({ error: 'New password must be different from your current password.' });
  const u = await User.findById(req.uid);
  if (!u) return res.status(401).json({ error: 'Please log in again.' });
  const matches = await bcrypt.compare(currentPassword, u.hash);
  if (!matches) return res.status(400).json({ error: 'Current password is incorrect.' });
  u.hash = await bcrypt.hash(newPassword, 10);
  u.resetHash = undefined;
  u.resetExp = undefined;
  await u.save();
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
  res.json({ _id: ex._id });
}));
app.get('/api/exams/:id', auth, ah(async (req, res) => {
  const ex = await mine(req, res); if (ex) res.json({ _id: ex._id, name: ex.name, primary: ex.primary, data: ex.data });
}));
app.put('/api/exams/:id', auth, ah(async (req, res) => {
  const ex = await mine(req, res); if (!ex) return;
  if (!isObj(req.body?.data)) return res.status(400).json({ error: 'Invalid data' });
  ex.data = req.body.data; ex.markModified('data'); await ex.save(); res.json({ ok: true });
}));
app.patch('/api/exams/:id', auth, ah(async (req, res) => {
  const ex = await mine(req, res); if (!ex) return;
  const { name, primary, archived } = req.body || {};
  if (typeof name === 'string' && name.trim()) ex.name = name.trim().slice(0, 80);
  if (archived === true && (ex.primary || primary === true)) return res.status(400).json({ error: 'Make another exam primary before archiving this one' });
  if (typeof archived === 'boolean') ex.archived = archived;
  if (primary === true && !ex.archived) { await Exam.updateMany({ user: req.uid }, { primary: false }); ex.primary = true; }
  await ex.save(); res.json({ ok: true });
}));
app.delete('/api/exams/:id', auth, ah(async (req, res) => {
  const ex = await mine(req, res); if (!ex) return;
  await ex.deleteOne();
  if (ex.primary) { const next = await Exam.findOne({ user: req.uid, archived: false }).sort({ createdAt: 1 }); if (next) { next.primary = true; await next.save(); } }
  res.json({ ok: true });
}));

app.use('/api', (_, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Server error' }); });

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../frontend/dist');
if (fs.existsSync(dist)) { app.use(express.static(dist)); app.get('*', (_, res) => res.sendFile(path.join(dist, 'index.html'))); }

const PORT = process.env.PORT || 5000;
mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/examtracker')
  .then(() => app.listen(PORT, () => console.log('ExamTracker running on http://localhost:' + PORT)))
  .catch((e) => { console.error('MongoDB connection failed:', e.message); process.exit(1); });
