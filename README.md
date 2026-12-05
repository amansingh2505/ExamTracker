# ExamTracker: multi-user, multi-exam study planner (React + Node + MongoDB)

frontend/ = React (Vite) UI · backend/ = Express API + MongoDB (Mongoose)

## 1. Create your MongoDB database (your own account)
1. Sign in at https://cloud.mongodb.com with your account and create a free cluster (M0).
2. Database Access: add a database user. Network Access: allow your IP (or 0.0.0.0/0 for hosting).
3. Connect → Drivers → copy the connection string and put it in `backend/.env` as MONGO_URI.
   The data is stored in your cluster, in the database named at the end of the string (examtracker).

## 2. Run locally
- Backend:  cd backend && cp .env.example .env (edit MONGO_URI and JWT_SECRET) && npm install && npm run dev
- Frontend: cd frontend && npm install && npm run dev → http://localhost:5173 (Vite proxies /api to port 5000)

## 3. One-server production run
cd frontend && npm install && npm run build, then cd ../backend && npm start → http://localhost:5000

## What you get
- Sign up, log in (Remember me), log out, forgot/reset password, private data per user.
- Several exams per user: one PRIMARY, any number of others. Each exam has its own plan, calendar, checklist, progress, mocks, notes and backlog recovery records. Add, rename, make primary, archive, delete.
- New exam: blank plan (dates + duration), CSV import, or the built-in GATE CSE 2027 template.
- **Universal CSV** (bottom of every dashboard: Import Data / Export Data / Download Sample CSV). One file holds the planner, syllabus, weightage and mocks. Header:
  `record_type,date,subject,topic,subtopic,tasks,plan_type,min_marks,max_marks,mock_name,score,total_marks,attempted,wrong,weak_subject,time_issue,corrections,priority,notes`
  record_type is `planner`, `syllabus`, `weightage` or `mock`. Tasks are separated by `|`. Dates: DD/MM/YYYY or YYYY-MM-DD. plan_type `mock` marks a mock day.
  Dashboard import shows a preview with the record count per section and lets you choose Add to existing or Replace existing for each section. New-exam CSV import also previews record counts, duplicate rows and invalid row numbers before creation. Only sections present in the file change.
  Older planner CSVs (date, topic, maths_topic, tasks, type) and mock CSVs (date, score, attempted, wrong, weak_subject, time_issue, corrections) still import.
- Download Sample CSV gives `ExamTracker_Complete_Template.csv` (example rows for all four sections) or a blank template. Export gives the complete universal CSV, each section on its own, or a JSON backup.
- Syllabus and weightage show exactly what you import (marked as your own, not official). Built-in GATE syllabus and weightage are used only for the GATE template; blank, CSV-created and other custom exams start with their own data. The GATE planner contains no HCL Hackathon tasks.
- Mocks tab: scheduled mocks plus **+ Add self mock test** (name, date, marks, total marks, subject, remarks; edit/delete). Self tests are kept separate, shown as diamonds on the graph, and never change your schedule.
- Add or remove your own tasks on any day; Break / Flag / Clear day; mock graph; weightage and syllabus (GATE template).
- **Intelligent backlog:** add topics with subject, priority, estimated hours and reason; auto-match exact syllabus topic IDs; link manually; schedule linked tasks and calendar events; detect missed tasks on backlog access; reschedule with preserved attempts; complete with optional explicit syllabus completion; inspect history and daily/weekly progress snapshots.

## Notes
- Password reset: no email service is connected, so the reset code is printed in the backend console. Plug in an email provider to send it.
- Not built yet: Excel/PDF import, study timer and sessions, notifications, combined Overall Progress across exams.
- Use HTTPS in production and keep .env out of Git (it is in .gitignore).


## Part 2: backlog, scheduling and recovery

The new backlog feature is stored inside the existing `Exam.data` document. It does not create a second database collection or replace the current planner/syllabus data.

Exam data additions (created lazily and backward-compatibly):
- `backlogItems`: stable backlog IDs, syllabus topic links, statuses, metadata and attempt history.
- `studyTasks`: linked task records with status and completion timestamps.
- `calendarEvents`: one retained event per scheduling attempt.
- `progressEvents`: event ledger used to update snapshots without recomputing past progress from today's syllabus.
- `progressSnapshots`: one snapshot per local date, updated in place when another event for that date is recorded.

Existing `data.b` legacy backlog strings are imported into `backlogItems` on first backlog load. The original `data.b` array is not deleted or rewritten. Existing `data.plan`, `data.d`, `data.sy`, `data.s`, `data.m`, `data.wg`, and `data.x` fields remain in place.

The Backlog & Smart Schedule workspace is available next to the existing Study dashboard. The existing calendar and planner day details show linked backlog records, and the existing Progress tab includes the backlog daily snapshot history. Scheduling and completion APIs are scoped to the authenticated user and the selected exam. Optimistic document concurrency rejects conflicting writes with HTTP 409 rather than silently overwriting another update.

### Deploying Part 2
1. Back up your MongoDB database before deployment.
2. Deploy the updated `backend/server.js` and frontend source together.
3. Run the existing backend and frontend install/build commands in the Run locally section.
4. No collection migration or database reset is required. Existing exam documents receive the new embedded arrays only when the backlog API is first used.
5. Confirm the app is served over HTTPS in production. Do not expose MongoDB credentials or JWT secrets.


## Part 3: administrator console

The administrator experience is available at `/admin` and uses the existing JWT login. Public registration always assigns `role: USER`; a frontend-supplied role is ignored. Admin APIs reload the account role and status from MongoDB on every request. Suspended accounts are blocked by the same authentication middleware used by the user application.

### Safe role-field migration

Back up MongoDB first, then from `backend/` run:

```bash
npm install
npm run migrate-admin-fields
```

This idempotent migration only fills missing or null fields: `role=USER`, `status=ACTIVE`, and `lastLoginAt=null`. It does not overwrite existing non-null values or touch exam data.

### Provision an administrator

Set `MONGO_URI` in `backend/.env`. Provision or promote a designated account from a secure server shell. Do not put the administrator password in frontend code or commit it to `.env`:

```bash
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='use-a-unique-12+-character-secret' npm run provision-admin
```

If the email already belongs to a user, the command promotes that account and retains its existing password by default. To deliberately reset the password at the same time, set `ADMIN_RESET_PASSWORD=true` for that command. The command creates no hardcoded credentials. On Windows PowerShell, set `$env:ADMIN_EMAIL`, `$env:ADMIN_PASSWORD` and optionally `$env:ADMIN_NAME`, run `npm run provision-admin`, then clear the password variable with `Remove-Item Env:ADMIN_PASSWORD`.

### Admin environment variables

- `MONGO_URI`: existing MongoDB connection string.
- `JWT_SECRET`: existing JWT signing secret; keep it server-side.
- `CLIENT_ORIGIN`: existing allowed frontend origin.
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`: supply only to the one-time provisioning command. `ADMIN_PASSWORD` must be 12–200 characters.
- `ADMIN_RESET_PASSWORD=true`: optional explicit reset switch for an existing admin account.

### Admin features and APIs

- `GET /api/admin/overview`, `/users`, `/users/:userId`, `/users/:userId/exams`, `/users/:userId/exams/:examId`, `/users/:userId/activity`, `/users/:userId/analytics`, `/activity`, `/analytics`, `/audit`.
- `PATCH /api/admin/users/:userId/status` suspends or reactivates USER accounts.
- `DELETE /api/admin/users/:userId` requires typed `DELETE`, administrator password reauthentication and MongoDB transactions. ADMIN accounts and the acting admin cannot be deleted through this endpoint.
- User activity records and administrator audit records use separate collections (`activitylogs`, `adminaudits`) with indexes for user/date/type lookups. Events include `BACKLOG_RECOVERED` when a recovery-required item is completed.
- Read-only user inspection never logs into the target account and does not expose hashes, JWTs, reset codes or other authentication secrets.

Admin dashboard counts and charts are sourced from MongoDB. Active-today means successful logins recorded today; it is not a claim of real-time online presence. User-directory pagination and sorting are performed server-side. Registration/activity sorts page users before the exam lookup; progress sorting computes the metric in a MongoDB lookup aggregation before pagination, without transferring exam documents to the browser.

### Deployment

1. Back up MongoDB.
2. Deploy the updated backend and frontend together.
3. Run `npm run migrate-admin-fields` once against the production database.
4. Provision at least one administrator using the secure CLI command above.
5. Build the frontend with `cd frontend && npm install && npm run build`.
6. Deploy the backend with `cd backend && npm install && npm start` and ensure `/admin` is served by the same SPA origin or a correctly configured reverse proxy.
7. Test USER denial, ADMIN access, suspension/reactivation, read-only inspection, audit logs and existing user flows against staging before production use.
