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
- Several exams per user: one PRIMARY, any number of others. Each exam has its own plan, calendar, checklist, progress, mocks and notes. Add, rename, make primary, archive, delete.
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

## Notes
- Password reset: no email service is connected, so the reset code is printed in the backend console. Plug in an email provider to send it.
- Not built yet: Excel/PDF import, study timer and sessions, notifications, combined Overall Progress across exams.
- Use HTTPS in production and keep .env out of Git (it is in .gitignore).
