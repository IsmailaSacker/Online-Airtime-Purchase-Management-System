# Online Airtime — React + Node.js platform for MAC-based session & airtime management

A developer-focused system for allocating time, tracking MAC-based device sessions, and auditing admin actions. Built with React, Express, and MySQL (BINARY UUIDs, JWT auth).

**Stack:**

- Frontend: React (Create React App)
- Backend: Node.js (Express)
- DB: MySQL (with BINARY(16) UUID storage)
- Other: axios, dotenv, mysql2, bcrypt, jsonwebtoken

**Repository structure (important files):**

- `server/` - Express API and server-side code
  - `server.js` - App entry point for backend
  - `controllers/` - Express route handlers
  - `services/dbService.js` - Database helpers and queries
  - `routes/` - Route definitions
  - `config/` - DB and other configuration helpers
- `src/` - React frontend
  - `src/components` - React components (Admin, Auth, Layout)
  - `src/api/axiosInstance.js` - configured axios instance for API calls
  - `src/App.js`, `src/index.js` - app bootstrap
- `public/` - React public assets

**Quick Start (development)**

1. Install dependencies for both frontend and backend (project root):

```powershell
# From project root
npm install
# Then install server dependencies (if separated)
cd server
npm install
cd ..
```

2. Create a `.env` file in `server/` (and optionally in project root) with required variables. See "Environment Variables" below.

3. Start the backend and frontend (two terminals):

```powershell
# Terminal 1: start backend
cd server
npm start

# Terminal 2: start frontend
cd ..

```

The React dev server runs by default on `http://localhost:3000` and the API server uses port `3002` (or the value in your `.env`).

**Environment Variables**

Create a `.env` file under `server/` and include the following (example names — update to match your local DB):

```
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=online_airtime_db
DB_PORT=3306
PORT=3002
JWT_SECRET=your_jwt_secret
NODE_ENV=development
```

If you use different connection strings or a managed DB, set values accordingly.

**Database & Migrations**

- The app expects a MySQL database. `server/services/dbService.js` includes initialization logic that attempts to create missing tables and run light initialization checks at startup.
- UUIDs are stored in `BINARY(16)` for efficiency; the helper functions `uuidToBinary` and `binaryToUuid` perform conversions.
- If you change the schema in production, prefer writing an explicit SQL migration rather than relying on the automatic `ALTER TABLE` behavior in `dbService`.

**Running Tests**

- The repo includes limited unit tests for React (Create React App default). Run:

```powershell
npm test
```

**Common Tasks & Commands**

- Start backend (server directory): `npm start` (runs `server/server.js`)
- Start frontend: `npm start` (from project root)
- Lint/format: depends on your local tools (not included by default)

**Admin features**

- Staff management (create/edit/delete admin/manager/agent accounts)
- Customer management - list customers, allocate airtime, suspend/reactivate, delete
- Device session handling by MAC address
- Packages (time bundles) creation and management
- Activity logging and audit trail for important admin actions

**Security notes**

- Ensure `JWT_SECRET` is unique in production.
- Use HTTPS when deploying the app.
- Use secure credentials for the DB and restrict access to DB server.

**Contribution**

- Fork the repo, open a feature branch, and submit PRs with clear descriptions and tests where applicable.
- For database migrations, add SQL migration files and update `server/services/dbService.js` initialization if needed.

**Troubleshooting**

- Backend exit code 1: check `server` terminal logs for stack traces. Common causes are:
  - DB credentials incorrect in `.env`
  - DB server not running
  - Port already in use
- Frontend compile errors: check console for missing imports or syntax errors. A formatter may have changed code — revert or fix errors as indicated.

**Contact & Support**

If you need additional help implementing features or preparing production deployments, open an issue in this repository or reach out to the maintainer.

---

_Last updated: November 30, 2025_
