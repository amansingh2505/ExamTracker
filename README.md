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
- Add or remove your own tasks on editable days; Break / Flag / Clear day; mock graph; weightage and syllabus (GATE template). Past calendar days open read-only.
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
- `progressSnapshots`: one snapshot per UTC calendar date; future/current snapshots may be updated while their date is not past, but past snapshots are never rebuilt from current syllabus state.
- `plannerTaskRecords`: stable records for custom planner tasks, including exam/date IDs, completion state and timestamps where those timestamps are actually known.
- `missedTaskIds`: immutable references identifying past-due backlog sessions that need recovery without rewriting the original task or calendar event.

Existing `data.b` legacy backlog strings are imported into `backlogItems` on first backlog load. The original `data.b` array is not deleted or rewritten. Existing `data.plan`, `data.d`, `data.sy`, `data.s`, `data.m`, `data.wg`, and `data.x` fields remain in place.

The Backlog & Smart Schedule workspace is available next to the existing Study dashboard. The existing calendar and planner day details show linked backlog records, and the Progress tab includes daily backlog activity charts and saved snapshot history. Scheduling and completion APIs are scoped to the authenticated user and selected exam. Repeated backlog creation uses a request ID for idempotency; repeated scheduling reuses the active attempt. Optimistic document concurrency rejects conflicting writes with HTTP 409 rather than silently overwriting another update.

### Historical calendar protection and Part 2 deployment
- Calendar dates are date-only strings compared in **UTC** by both frontend and backend. A day becomes historical at 00:00 UTC. Backlog start times are also interpreted/displayed as UTC. This avoids browser/server timezone disagreement; users in India will see the UTC day boundary at 05:30 IST.
- Past planner days are checked inside the backend whole-exam `PUT /api/exams/:id` route. Any changed or omitted past day, past day details, or plan date origin is rejected with HTTP 403 and `HISTORICAL_DATE_LOCKED`. The frontend additionally removes editing controls for past days.
- Backlog completion rejects past-dated sessions. Missed detection adds a recovery marker and a detection event for the current day; it does not rewrite the original past task, attempt, calendar event or past snapshot. Recovery creates a new attempt linked to the missed task.
- Existing legacy custom tasks/backlog strings with no saved creation/completion timestamp are explicitly marked as timestamp-unavailable; the application does not invent their historical timestamps.

1. Back up your MongoDB database before deployment.
2. Deploy the updated backend and frontend source together.
3. Run `cd backend && npm install && npm test`. Run `cd frontend && npm install && npm run build`.
4. No collection migration or database reset is required. New embedded arrays/fields are added lazily inside existing `Exam.data`; existing collections and documents are retained.
5. For rollback, retain the pre-deployment MongoDB backup. Do not run an older whole-document planner writer against the new data unless it preserves `plannerTaskRecords` and `missedTaskIds`; restore the backup before a full code rollback if that older writer would drop these fields.
6. Confirm the app is served over HTTPS in production. Do not expose MongoDB credentials or JWT secrets.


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

## Part 1 UI and account-management refresh

- The user header now exposes **My Account** rather than separate account and logout controls. Logout is inside My Account → Security.
- My Account is organized into My Profile, Exam Settings, Data Management and Security. Profile-name changes are saved through `PATCH /api/me`; the profile initial updates from the edited name.
- Exam rename, primary selection, archive/restore and delete actions are in My Account → Exam Settings. Exam operations remain authenticated and scoped to the signed-in user's own exam documents. Deleting a primary exam promotes an existing active exam using the existing backend behavior.
- The existing complete CSV/JSON export dialog is opened from My Account → Data Management. Its export formats and source data routines remain the existing engine implementation.
- Admin overview charts are now SVG bar charts with numeric axes, date labels, per-value hover titles, coordinated metric colors and explicit empty-state handling. They continue to consume the existing MongoDB-backed admin analytics endpoints; no historical values are synthesized.
- The admin sidebar uses compact rectangular navigation states and a compact “Hi, Admin” identity label with the administrator email retained in the profile area.
- The backlog/home panel no longer exposes the old Export Backup or Reset All Data controls. Existing backlog scheduling, recovery and task functions remain in place.
- No new frontend chart dependency or MongoDB migration is required for this UI refresh.

### Part 1 deployment notes

Deploy the updated frontend and backend together. The new `PATCH /api/me` endpoint only updates the authenticated user's display name and records a profile-update activity event. It does not change email, role, status, password, exam documents or historical study data. Existing Part 3 role-field migration/provisioning instructions still apply; this refresh does not require a new migration.

## ExamTracker shortcut / website icon

The supplied ExamTracker book-and-graduation-cap artwork is configured as the site's favicon, Apple touch icon, and Android/Chrome web-app icon. The files are in `frontend/public/`, and `frontend/index.html` references them. The web manifest is `frontend/public/site.webmanifest`.

After deploying the updated frontend, open the site once in Chrome. If an older shortcut still shows the previous generic icon, remove that shortcut and create it again so Chrome fetches the new icon. On Android, use Chrome's menu → **Add to Home screen** (or **Install app**, if offered). On desktop Chrome, use **Save and share → Create shortcut**. The shortcut uses the site's favicon; the installable app icon uses the manifest's 192×192 and 512×512 PNGs. If a service worker/offline support is not configured elsewhere, this icon update does not add offline functionality.
