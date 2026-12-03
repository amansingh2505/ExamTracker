ExamTracker Phase 3 — changed files only

Replace these files in your existing Phase 2 project:

1. ExamTracker/backend/server.js
2. ExamTracker/frontend/src/Exams.jsx
3. ExamTracker/frontend/src/index.css

Do not replace engine.js, data.js, App.jsx, Auth.jsx, api.js, package.json, or any other Phase 1/2 files.

Changes:
- Account Settings entry in the existing ExamTracker header.
- Change Password form calls POST /api/me/password. The backend verifies the current bcrypt hash and stores only a new bcrypt hash.
- Delete Account uses a warning step, typed DELETE confirmation, and current-password reauthentication. DELETE /api/me removes only the authenticated user's Exam documents and User document inside one MongoDB transaction.
- Auth middleware checks that the JWT subject still exists, so a deleted account cannot keep using an unexpired token to create or access data.
- Sensitive account actions are rate-limited.
- Mobile syllabus management layout is changed to CSS grid so Edit/Delete controls no longer squeeze the topic title into a one-character column.
- Existing Phase 2 CSV/date functionality and Phase 1 syllabus data are not modified by these files.

Important database requirement:
Account deletion uses MongoDB transactions. The MongoDB deployment must be a replica set or sharded cluster (MongoDB Atlas is suitable). On standalone MongoDB, deletion fails safely with a configuration message; it does not fall back to a partial non-transactional delete.

Verification:
- Node syntax check passed for backend/server.js and frontend/src/engine.js (Phase 2 file retained separately).
- JSX/browser build and live MongoDB integration tests were not run in this environment because frontend dependencies and a test database were not available.
- Do not test account deletion against your real account. Use a separate test account after deploying the backend.
