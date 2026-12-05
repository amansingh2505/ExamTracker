import test from 'node:test';
import assert from 'node:assert/strict';
import { utcToday, validDateOnly, isPastDate, protectHistoricalCalendar, syncCustomPlannerTaskRecords } from './calendar-integrity.js';

test('date-only validation and UTC day boundary are consistent', () => {
  assert.equal(validDateOnly('2026-12-05'), true);
  assert.equal(validDateOnly('2026-02-30'), false);
  assert.equal(isPastDate('2026-12-04', '2026-12-05'), true);
  assert.equal(isPastDate('2026-12-05', '2026-12-05'), false);
  assert.equal(utcToday(new Date('2026-12-05T00:00:00.000Z')), '2026-12-05');
});

test('whole-exam payload cannot change a past planner day', () => {
  const current = { plan:{start:'2026-12-01',days:[{m:'Math',t:['Read']} ]}, d:{'0':{c:[true],ex:['Custom'],n:'Saved'}} };
  const incoming = structuredClone(current); incoming.d['0'].n = 'Tampered';
  const result = protectHistoricalCalendar(current, incoming, '2026-12-05');
  assert.equal(result.ok, false);
  assert.match(result.error, /historical/i);
});

test('whole-exam payload cannot shift dates after historical days exist', () => {
  const current = { plan:{start:'2026-12-01',days:[{m:'Math',t:['Read']}]}, d:{'0':{c:[true]}} };
  const incoming = structuredClone(current); incoming.plan.start='2026-12-02';
  assert.equal(protectHistoricalCalendar(current, incoming, '2026-12-05').ok, false);
});

test('unchanged historical data passes and remains byte-for-byte equivalent', () => {
  const current = { plan:{start:'2026-12-01',days:[{m:'Math',t:['Read']},{m:'Physics',t:['Practice']}]}, d:{'0':{c:[true],ex:['Custom'],n:'Saved'}} };
  const incoming = structuredClone(current); incoming.d['1']={c:[false],n:'Today'};
  const result = protectHistoricalCalendar(current, incoming, '2026-12-02');
  assert.equal(result.ok, true);
  assert.deepEqual(result.data.d['0'], current.d['0']);
});

test('custom task records have stable IDs and do not mutate historical day blobs', () => {
  const historicalDay = { ex:['Old custom'], c:[false], n:'Old note' };
  const current = { plan:{start:'2026-12-01',days:[{m:'Math',t:['Read']}]}, d:{'0':structuredClone(historicalDay)} };
  const incoming = structuredClone(current);
  syncCustomPlannerTaskRecords(current, incoming, 'exam-1', new Date('2026-12-05T00:00:00Z'));
  assert.deepEqual(incoming.d['0'], historicalDay);
  assert.equal(incoming.plannerTaskRecords.length, 1);
  assert.equal(incoming.plannerTaskRecords[0].createdAt, null);
  assert.equal(incoming.plannerTaskRecords[0].createdAtUnavailable, true);
  const second = structuredClone(incoming);
  syncCustomPlannerTaskRecords(incoming, second, 'exam-1', new Date('2026-12-06T00:00:00Z'));
  assert.equal(second.plannerTaskRecords.length, 1);
  assert.equal(second.plannerTaskRecords[0].id, incoming.plannerTaskRecords[0].id);
});

test('today custom task gets a persistent ID and completion timestamp', () => {
  const current = { plan:{start:'2026-12-05',days:[{m:'Math',t:['Read']}]}, d:{} };
  const incoming = { plan:current.plan, d:{'0':{ex:['Custom'],c:[false,false]}} };
  syncCustomPlannerTaskRecords(current, incoming, 'exam-1', new Date('2026-12-05T09:00:00Z'));
  const id = incoming.d['0'].exIds[0];
  assert.ok(id);
  const next = structuredClone(incoming); next.d['0'].c[1]=true;
  syncCustomPlannerTaskRecords(incoming, next, 'exam-1', new Date('2026-12-05T10:00:00Z'));
  assert.equal(next.plannerTaskRecords[0].completed, true);
  assert.equal(next.plannerTaskRecords[0].completedAt, '2026-12-05T10:00:00.000Z');
});

test('deleting an earlier custom task does not reassign another task ID', () => {
  const current = { plan:{start:'2026-12-05',days:[{m:'Math',t:['Read']}]}, d:{} };
  const first = { plan:current.plan, d:{'0':{ex:['First','Second'],c:[false,false,false]}} };
  syncCustomPlannerTaskRecords(current, first, 'exam-1', new Date('2026-12-05T09:00:00Z'));
  const secondId = first.d['0'].exIds[1];
  const afterDelete = structuredClone(first);
  afterDelete.d['0'].ex.splice(0,1);
  afterDelete.d['0'].c.splice(1,1);
  afterDelete.d['0'].exIds.splice(0,1);
  syncCustomPlannerTaskRecords(first, afterDelete, 'exam-1', new Date('2026-12-05T10:00:00Z'));
  assert.equal(afterDelete.d['0'].exIds[0], secondId);
  assert.equal(afterDelete.plannerTaskRecords.find(x=>x.id===secondId).status, 'Active');
  assert.equal(afterDelete.plannerTaskRecords.filter(x=>x.status==='Deleted').length, 1);
});

test('invalid plan start dates cannot bypass historical protection', () => {
  const current = { plan:{start:'not-a-date',days:[]}, d:{'0':{c:[true]}} };
  assert.equal(protectHistoricalCalendar(current, structuredClone(current), '2026-12-05').ok, false);
});

test('omitting a past day or changing its planned task list is rejected', () => {
  const current = { plan:{start:'2026-12-01',days:[{m:'Math',t:['Read']},{m:'Physics',t:['Practice']}]}, d:{'0':{c:[true]}} };
  const omitted = structuredClone(current); delete omitted.d['0'];
  assert.equal(protectHistoricalCalendar(current, omitted, '2026-12-05').ok, false);
  const changedPlan = structuredClone(current); changedPlan.plan.days[0].t[0]='Changed';
  assert.equal(protectHistoricalCalendar(current, changedPlan, '2026-12-05').ok, false);
});

test('today and future planner records remain editable', () => {
  const current = { plan:{start:'2026-12-05',days:[{m:'Math',t:['Read']}]}, d:{} };
  const incoming = structuredClone(current); incoming.d['0']={c:[true]};
  assert.equal(protectHistoricalCalendar(current, incoming, '2026-12-05').ok, true);
});

test('missed detection preserves the original historical task, attempt, event and snapshot', async () => {
  const { markMissedForRecovery } = await import('./calendar-integrity.js');
  const task = { id:'task-old', backlogId:'backlog-1', status:'Scheduled', scheduledDate:'2026-12-04', title:'Old session' };
  const attempt = { id:'attempt-old', taskId:'task-old', status:'Scheduled', scheduledDate:'2026-12-04' };
  const event = { id:'event-old', taskId:'task-old', status:'Scheduled', date:'2026-12-04' };
  const pastSnapshot = { date:'2026-12-04', tasksScheduled:1, tasksCompleted:0, tasksMissed:0 };
  const data = { studyTasks:[structuredClone(task)], backlogItems:[{id:'backlog-1',status:'Scheduled',activeAttemptId:'attempt-old',attempts:[structuredClone(attempt)]}], calendarEvents:[structuredClone(event)], progressSnapshots:[structuredClone(pastSnapshot)], missedTaskIds:[] };
  const result = markMissedForRecovery(data, data.studyTasks[0], '2026-12-05');
  assert.equal(result.status, 'Recovery Required');
  assert.equal(data.studyTasks[0].status, 'Scheduled');
  assert.deepEqual(data.backlogItems[0].attempts[0], attempt);
  assert.deepEqual(data.calendarEvents[0], event);
  assert.deepEqual(data.progressSnapshots[0], pastSnapshot);
  assert.deepEqual(data.missedTaskIds, ['task-old']);
});
