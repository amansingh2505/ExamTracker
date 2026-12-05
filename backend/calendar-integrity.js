import { isDeepStrictEqual } from 'node:util';

// Calendar dates are date-only values interpreted consistently in UTC.
export const utcToday = (now = new Date()) => now.toISOString().slice(0, 10);
export const validDateOnly = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};
export const isPastDate = (value, today = utcToday()) => validDateOnly(value) && value < today;

const DEFAULT_PLAN_START = '2026-12-02';
const dateAt = (start, index) => {
  if (!validDateOnly(start) || !Number.isInteger(index) || index < 0) return null;
  const [y, m, d] = start.split('-').map(Number);
  const value = new Date(Date.UTC(y, m - 1, d + index));
  return value.toISOString().slice(0, 10);
};
// Accept legacy date strings written by older CSV imports (for example
// 2026-12-2), but always compare and persist the canonical YYYY-MM-DD value.
export const normalizePlanStart = value => {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};
const planStart = data => normalizePlanStart(data?.plan?.start) || (data?.plan?.start ? null : DEFAULT_PLAN_START);

/**
 * Reject unsafe attempts to rewrite a past day in the legacy whole-exam PUT.
 * The server retains its own historical copy even when the submitted payload
 * omits a past key. A changed plan origin is rejected once any past plan day
 * exists, because day-index records would otherwise point at different dates.
 */
export function protectHistoricalCalendar(current = {}, incoming = {}, today = utcToday()) {
  const oldStart = planStart(current);
  const newStart = planStart(incoming);
  if (!oldStart || !newStart) return { ok: false, error: 'The planner start date is invalid. Refresh the exam before saving calendar changes.' };
  // Repair the legacy formatting in the payload while retaining the same date
  // and day-index mapping; this does not unlock or rewrite historical entries.
  if (incoming.plan && typeof incoming.plan === 'object') {
    incoming = { ...incoming, plan: { ...incoming.plan, start: newStart } };
  }
  const oldDays = Array.isArray(current.plan?.days) ? current.plan.days : [];
  const oldDaily = current.d && typeof current.d === 'object' ? current.d : {};
  const newDaily = incoming.d && typeof incoming.d === 'object' ? incoming.d : {};
  const historicalIndexes = new Set();

  const max = Math.max(oldDays.length, ...Object.keys(oldDaily).map(k => /^\d+$/.test(k) ? Number(k) + 1 : 0));
  for (let index = 0; index < max; index++) {
    const date = dateAt(oldStart, index);
    if (date && date < today) historicalIndexes.add(index);
  }
  if (!historicalIndexes.size) return { ok: true, data: incoming };
  if (oldStart !== newStart) {
    return { ok: false, error: 'The plan start date cannot be changed while it contains historical calendar records. Past dates are permanently locked.' };
  }

  const safe = { ...incoming };
  const safeDaily = { ...newDaily };
  const safePlan = incoming.plan && typeof incoming.plan === 'object' ? { ...incoming.plan } : incoming.plan;
  const safePlanDays = Array.isArray(safePlan?.days) ? safePlan.days.slice() : null;

  for (const index of historicalIndexes) {
    const key = String(index);
    const previousDay = oldDaily[key];
    const submittedDay = newDaily[key];
    if (!isDeepStrictEqual(previousDay, submittedDay)) {
      return { ok: false, error: `Calendar date ${dateAt(oldStart, index)} is historical and cannot be changed.` };
    }
    if (index < oldDays.length && !isDeepStrictEqual(oldDays[index], incoming.plan?.days?.[index])) {
      return { ok: false, error: `Planner entry for ${dateAt(oldStart, index)} is historical and cannot be changed.` };
    }
    if (previousDay !== undefined) safeDaily[key] = previousDay;
    if (safePlanDays && index < oldDays.length) safePlanDays[index] = oldDays[index];
  }
  safe.d = safeDaily;
  if (safePlan && safePlanDays) safe.plan = { ...safePlan, days: safePlanDays };
  // Switching between the built-in and imported planner changes the date map.
  if (!!current.plan !== !!incoming.plan) {
    return { ok: false, error: 'The planner type cannot be replaced while historical calendar records exist.' };
  }
  return { ok: true, data: safe };
}

export function syncCustomPlannerTaskRecords(current = {}, incoming = {}, examId, now = new Date()) {
  const records = Array.isArray(current.plannerTaskRecords) ? current.plannerTaskRecords.map(x => ({ ...x })) : [];
  const days = incoming.d && typeof incoming.d === 'object' ? incoming.d : {};
  const start = planStart(incoming);
  const baseDays = Array.isArray(incoming.plan?.days) ? incoming.plan.days : [];
  const activeKeys = new Set();
  for (const [dayKey, day] of Object.entries(days)) {
    if (!/^\d+$/.test(dayKey) || !day || typeof day !== 'object') continue;
    const index = Number(dayKey);
    const date = dateAt(start, index);
    if (!date) continue;
    const extras = Array.isArray(day.ex) ? day.ex : [];
    const baseCount = Array.isArray(baseDays[index]?.t) ? baseDays[index].t.length : 0;
    const historical = isPastDate(date);
    const savedIds = Array.isArray(day.exIds) ? day.exIds.slice() : [];
    if (!historical) day.exIds = savedIds;
    const occurrences = new Map();
    extras.forEach((title, extraIndex) => {
      if (typeof title !== 'string' || !title.trim()) return;
      const cleanTitle = title.trim();
      const occurrence = occurrences.get(cleanTitle) || 0;
      occurrences.set(cleanTitle, occurrence + 1);
      const key = `${date}|${cleanTitle}|${occurrence}`;
      activeKeys.add(key);
      let record = records.find(x => x.identityKey === key && x.status !== 'Deleted');
      if (!record && savedIds[extraIndex]) record = records.find(x => x.id === savedIds[extraIndex] && x.date === date && x.title === cleanTitle && x.status !== 'Deleted');
      if (!record) {
        const previousDay = current.d?.[dayKey];
        const existedBefore = Array.isArray(previousDay?.ex) && previousDay.ex.includes(title);
        const id = crypto.randomUUID();
        if (!historical) day.exIds[extraIndex] = id;
        const isAlreadyDone = Array.isArray(day.c) && day.c[baseCount + extraIndex] === true;
        record = { id, examId: String(examId), date, title: cleanTitle, createdAt: (historical || existedBefore) ? null : now.toISOString(), createdAtUnavailable: historical || existedBefore, completed: isAlreadyDone, completedAt: null, completionTimestampUnavailable: isAlreadyDone, completionStatusUnavailable: historical && !Array.isArray(day.c), source: 'planner-custom', subject: baseDays[index]?.m || null, status: 'Active', identityKey: key };
        records.push(record);
      } else {
        if (!historical) day.exIds[extraIndex] = record.id;
        record.identityKey = key;
        record.title = cleanTitle;
        record.subject = baseDays[index]?.m || record.subject || null;
      }
      const checkIndex = baseCount + extraIndex;
      const completed = Array.isArray(day.c) && day.c[checkIndex] === true;
      if (!historical && completed && !record.completed) { record.completed = true; record.completedAt = now.toISOString(); record.completionTimestampUnavailable = false; }
      if (!completed && record.completed && !historical) { record.completed = false; record.completedAt = null; }
    });
    if (!historical) day.exIds = day.exIds.slice(0, extras.length);
  }
  // Keep removed records for auditability; never mutate a historical task record.
  for (const record of records) {
    if (record.status === 'Deleted') continue;
    if (!activeKeys.has(record.identityKey) && !isPastDate(record.date)) {
      record.status = 'Deleted';
      record.deletedAt = now.toISOString();
    }
  }
  incoming.plannerTaskRecords = records;
  return incoming;
}

/**
 * Mark a past-due backlog task as needing recovery without editing the task,
 * its attempt, its calendar event, or any past progress snapshot.
 */
export function markMissedForRecovery(data, task, today = utcToday()) {
  if (!data || !task || task.status !== 'Scheduled' || !isPastDate(task.scheduledDate, today)) return null;
  data.missedTaskIds = Array.isArray(data.missedTaskIds) ? data.missedTaskIds : [];
  if (data.missedTaskIds.includes(task.id)) return null;
  const item = (Array.isArray(data.backlogItems) ? data.backlogItems : []).find(x => x.id === task.backlogId);
  if (!item || item.status === 'Completed' || item.status === 'Archived') return null;
  data.missedTaskIds.push(task.id);
  item.status = 'Recovery Required';
  item.recoveryStatus = 'Required';
  item.activeAttemptId = null;
  item.recoveryTaskIds = [...new Set([...(Array.isArray(item.recoveryTaskIds) ? item.recoveryTaskIds : []), task.id])];
  return item;
}
