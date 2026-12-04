# Syed Medical Core

A complete, production-shaped hospital management system for a multi-department clinic or hospital. SYED MEDICAL CORE covers the full patient journey  -  registration, scheduling, outpatient and inpatient care, pharmacy, diagnostics, billing, inventory and analytics  -  behind a role-based admin workspace.

The interface uses a clean clinical design language: a deep navy sidebar, a soft blue/teal accent palette, warm off-white surfaces, Manrope/DM Sans typography, and clear data-first layouts. It includes a public landing page and a role-aware workspace.

## Screens

| Dashboard | Patients |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard.jpeg) | ![Patients](docs/screenshots/patients.jpeg) |

| Appointments | OPD / IPD |
| --- | --- |
| ![Appointments](docs/screenshots/appointments.jpeg) | ![OPD / IPD](docs/screenshots/opd.jpeg) |

| Pharmacy | Laboratory |
| --- | --- |
| ![Pharmacy](docs/screenshots/pharmacy.jpeg) | ![Laboratory](docs/screenshots/laboratory.jpeg) |

| Billing | Reports |
| --- | --- |
| ![Billing](docs/screenshots/billing.jpeg) | ![Reports](docs/screenshots/reports.jpeg) |

| Beds & wards | Staff |
| --- | --- |
| ![Beds and wards](docs/screenshots/beds.jpeg) | ![Staff](docs/screenshots/staff.jpeg) |

| Inventory | Settings |
| --- | --- |
| ![Inventory](docs/screenshots/inventory.jpeg) | ![Settings](docs/screenshots/settings.jpeg) |

| Patient file | |
| --- | --- |
| ![Patient detail](docs/screenshots/patient-detail.jpeg) | |

---

## Table of contents

1. [Feature map](#feature-map)
2. [Roles and permissions](#roles-and-permissions)
3. [Tech stack](#tech-stack)
4. [Project structure](#project-structure)
5. [Database schema](#database-schema)
6. [API reference](#api-reference)
7. [Getting started](#getting-started)
8. [Environment variables](#environment-variables)
9. [Seeded accounts and data](#seeded-accounts-and-data)
10. [Scripts](#scripts)
11. [Security notes](#security-notes)
12. [Design system](#design-system)

---

## Feature map

| Module | What it does |
| --- | --- |
| **Dashboard** | Live census, appointments today, revenue snapshot, bed occupancy, diagnostics in progress, department load, alerts and quick actions. |
| **Patients** | Longitudinal patient registry with search, filters, sorting and pagination. Registration wizard, profile editing, emergency contacts, allergies, medical history, document uploads and soft deactivation. Auto-generated patient codes (`PT-00001`). |
| **Patient file** | One screen per patient: demographics, visit history, admissions, prescriptions, lab requests, invoices and uploaded documents. |
| **Appointments** | Doctor schedules, live slot availability, booking, rescheduling, status flow (`scheduled → completed / cancelled / no_show`) and one-active-booking-per-slot protection. |
| **Doctors & staff** | Staff directory, departments, doctor profiles and consultation fees, weekly schedules, shift rota, attendance register and account activation. |
| **OPD / IPD** | Outpatient consultations with vitals, diagnosis, notes and prescriptions; inpatient admissions, bed assignment, transfers and discharge summaries. |
| **Beds & wards** | Ward/room/bed hierarchy, live occupancy grid, bed availability by ward type, admission and discharge from the bed board. |
| **Pharmacy** | Medicine catalogue, stock levels, reorder alerts, expiry warnings, suppliers, purchase orders, stock adjustments, stock movement ledger, prescription queue and dispensing with automatic stock deduction. |
| **Laboratory** | Test catalogue, lab requests, sample collection, per-parameter results, status workflow, printable PDF reports. |
| **Billing** | Invoices with line items, tax and discounts, partial payments, payment history, cancellation, outstanding balances and PDF invoices. |
| **Inventory** | General stores catalogue (consumables, equipment, linen), vendors, stock in/out/adjust transactions and low-stock visibility. |
| **Reports & analytics** | Date-range reporting with presets, revenue vs billed trend, patient registration trend, department and doctor performance tables, plus PDF and Excel export packs. |
| **Settings** | Hospital identity (printed on invoices and lab reports), currency and timezone, per-role permission matrix, role summary, audit trail with filters, and a portable JSON application backup. |

Additional cross-cutting features:

- JWT authentication with bcrypt password hashing and an 8-hour session.
- Permission checks on **every** protected API route, not just in the UI.
- Audit logging for logins, creates, updates, deletions, payments, dispensing, exports and backups.
- Toast notifications, skeleton/loading states, empty states and confirmation dialogs.
- Responsive layout: collapsible sidebar, mobile drawer, horizontally scrollable tables.
- PDF generation with PDFKit (invoices, lab reports, report packs) and Excel generation with ExcelJS.

---

## Roles and permissions

Seven fixed roles:

| Role | Key | Typical access |
| --- | --- | --- |
| Administrator | `admin` | Full access to every module. Bypasses permission checks. |
| Doctor | `doctor` | Dashboard, patients, appointments, OPD/IPD, beds, laboratory, reports; prescription creation. |
| Nurse | `nurse` | Dashboard, patients, appointments, OPD/IPD, beds, laboratory; vitals and admissions. |
| Receptionist | `receptionist` | Dashboard, patients, appointments, beds, billing. |
| Pharmacist | `pharmacy` | Dashboard, patients, pharmacy, inventory, reports. |
| Lab Technician | `lab_technician` | Dashboard, patients, laboratory, reports. |
| Accountant | `accountant` | Dashboard, billing, inventory, reports. |

Permissions are stored per **role × module** with four actions: `can_view`, `can_create`, `can_edit`, `can_delete`. The matrix is editable in **Settings → Access control** and is enforced server-side by the `authorize(module, action)` middleware.

Permission modules: `dashboard`, `patients`, `appointments`, `staff`, `opd_ipd`, `beds`, `pharmacy`, `laboratory`, `billing`, `inventory`, `reports`, `settings`.

Rules:

- Admins always have full access and cannot be locked out.
- Granting create/edit/delete automatically enables view.
- Removing view clears the other actions.
- The client hides routes and buttons the role cannot use; the API rejects them regardless.

---

## Tech stack

**Frontend**

- React 18 + Vite 6
- React Router 6
- Tailwind CSS 3 with a custom brand scale
- Recharts (area, bar and line charts)
- React Hook Form + Zod resolvers
- Axios with JWT interceptor
- React Hot Toast
- Lucide icons, date-fns

**Backend**

- Node.js (ES modules) + Express 4
- PostgreSQL via `pg` (connection pool, transactions)
- Zod request validation
- JWT (`jsonwebtoken`) + `bcryptjs`
- Helmet, CORS, Morgan, `express-rate-limit`
- Multer uploads, PDFKit, ExcelJS

**Tooling**

- npm workspaces (`client`, `server`)
- `concurrently` for one-command development
- `nodemon` for the API

---

## Project structure

```text
hms/
├─ package.json                  # workspace root, dev/build/start scripts
├─ README.md
├─ .gitignore
├─ client/
│  ├─ index.html
│  ├─ vite.config.js             # dev proxy for /api and /uploads
│  ├─ tailwind.config.js
│  ├─ postcss.config.js
│  ├─ package.json
│  └─ src/
│     ├─ main.jsx
│     ├─ App.jsx                 # routes + permission guards
│     ├─ index.css               # design tokens, panels, tables, animations
│     ├─ components/
│     │  ├─ Layout.jsx           # sidebar, topbar, command search, profile menu
│     │  ├─ DataTable.jsx        # table shell + pagination
│     │  ├─ PatientFormModal.jsx
│     │  └─ ui.jsx               # Button, Input, Select, Modal, Badge, Tabs, …
│     ├─ context/
│     │  └─ AuthContext.jsx      # token, user, permissions, can(), login/logout
│     ├─ lib/
│     │  ├─ api.js               # axios instance, error helper
│     │  ├─ constants.js         # roles, modules, statuses, options
│     │  └─ format.js            # currency/date/age/download helpers
│     └─ pages/
│        ├─ Login.jsx
│        ├─ Dashboard.jsx
│        ├─ Patients.jsx
│        ├─ PatientDetail.jsx
│        ├─ Appointments.jsx
│        ├─ Opd.jsx
│        ├─ Beds.jsx
│        ├─ Staff.jsx
│        ├─ Pharmacy.jsx
│        ├─ Laboratory.jsx
│        ├─ Billing.jsx
│        ├─ Inventory.jsx
│        ├─ Reports.jsx
│        ├─ Settings.jsx
│        └─ NotFound.jsx
└─ server/
   ├─ package.json
   ├─ .env.example
   ├─ uploads/                  # patient documents (gitignored)
   └─ src/
      ├─ index.js               # boot + graceful shutdown
      ├─ app.js                 # express app, middleware, route mounting
      ├─ config/
      │  ├─ env.js              # dotenv + defaults
      │  └─ db.js               # pool, query, withTransaction
      ├─ db/
      │  ├─ schema.sql          # full DDL
      │  ├─ setup.js            # create/reset database + apply schema
      │  └─ seed.js             # demo hospital, users, clinical data
      ├─ middleware/
      │  ├─ auth.js             # authenticate, authorize, permission loader
      │  ├─ validate.js         # zod body/query validation
      │  ├─ upload.js           # multer storage + file filters
      │  └─ error.js            # notFound + errorHandler
      ├─ validators/schemas.js  # every request payload shape
      ├─ routes/                # one router per domain
      ├─ controllers/           # request → service/db → response
      ├─ services/
      │  ├─ auditService.js
      │  ├─ billingService.js
      │  ├─ pharmacyService.js
      │  ├─ reportService.js
      │  ├─ pdfService.js
      │  └─ excelService.js
      └─ utils/                 # ApiError, ids, dates, pagination, asyncHandler
```

---

## Database schema

35 tables, all with timestamps and referential integrity. Highlights:

**Identity & access**
`departments`, `users` (role, department, doctor profile fields, password hash, active flag), `role_permissions` (role × module × four actions), `audit_logs`.

**Patients & scheduling**
`patients` (auto `patient_code`, demographics, emergency contact, allergies, history), `patient_documents`, `doctor_schedules` (weekday, start/end, slot length, room), `appointments` (unique active slot per doctor/date/time), `shifts`, `attendance`.

**Clinical**
`opd_visits` (vitals, diagnosis, notes), `admissions` (bed, doctor, reason, discharge), `bed_transfers`, `prescriptions`, `prescription_items`.

**Facility**
`wards`, `rooms`, `beds` (status: available/occupied/maintenance/reserved), `hospital_settings`.

**Pharmacy**
`suppliers`, `medicines` (batch, expiry, purchase/selling price, reorder level), `purchases`, `purchase_items`, `medicine_stock_movements`.

**Laboratory**
`lab_tests` (catalogue with reference ranges and price), `lab_requests`, `lab_request_items` (result value, flag, remarks).

**Finance**
`invoices` (subtotal, discount, tax, total, paid, balance, status), `invoice_items`, `payments`.

**Stores**
`inventory_vendors`, `inventory_items`, `inventory_transactions`.

Key integrity rules:

- Appointment uniqueness uses a partial unique index so cancelled/no-show rows do not block rebooking.
- Patients and staff are **soft-deactivated** (`is_active`) rather than hard-deleted, preserving history.
- Money is `NUMERIC(12,2)` and rounded server-side.
- Every foreign key has an explicit delete behavior (`RESTRICT`, `SET NULL` or `CASCADE` where safe).

The authoritative DDL is [`server/src/db/schema.sql`](server/src/db/schema.sql).

---

## API reference

Base URL: `http://localhost:5000/api`
All routes except `POST /auth/login` require `Authorization: Bearer <token>`.

Responses follow:

```json
{ "success": true, "data": …, "pagination": { "total": 0, "page": 1, "limit": 20, "totalPages": 1 } }
```

```json
{ "success": false, "message": "…", "details": null }
```

### Auth  -  `/auth`

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/login` | `{ email, password }` → token + user + permissions. Rate limited. |
| GET | `/me` | Current user and permission map. |
| POST | `/change-password` | `{ currentPassword, newPassword }`. |
| POST | `/logout` | Audit event. |

### Dashboard  -  `/dashboard`

`GET /stats`, `GET /charts`, `GET /today-appointments`, `GET /alerts`.

### Patients  -  `/patients`

`GET /`, `GET /lookup`, `POST /`, `GET /:id`, `PUT /:id`, `DELETE /:id` (soft deactivate),
`POST /:id/documents` (multipart), `DELETE /documents/:documentId`.

Query: `page`, `limit`, `search`, `status`, `gender`, `bloodGroup`, `sortBy`, `sortDir`.

### Appointments  -  `/appointments`

`GET /slots`, `GET /`, `POST /`, `GET /:id`, `PUT /:id`, `PATCH /:id/status`, `DELETE /:id` (cancel).

### Staff  -  `/staff`

`GET /doctors`, `GET|POST /users`, `GET|PUT|DELETE /users/:id`,
`GET|POST /attendance`, `GET|POST|PUT|DELETE /shifts`, `GET|POST|PUT|DELETE /schedules`.

### Departments  -  `/departments`

`GET /`, `POST /`, `PUT /:id`, `DELETE /:id` (managed under the `settings` permission).

### OPD / IPD  -  `/opd`, `/admissions`, `/prescriptions`

- `GET|POST /opd/visits`, `GET|PUT /opd/visits/:id`
- `GET|POST /admissions`, `GET|PUT /admissions/:id`, `POST /admissions/:id/transfer`, `POST /admissions/:id/discharge`
- `GET|POST /prescriptions`, `GET /prescriptions/:id`, `PATCH /prescriptions/:id/cancel`, `POST /prescriptions/:id/dispense`

### Beds & wards  -  `/wards`, `/rooms`, `/beds`

CRUD on each, plus `GET /beds/availability`.

### Pharmacy  -  `/pharmacy`

Medicines CRUD, `POST /medicines/:id/stock`, `GET /medicines/alerts`, `GET /stock-movements`,
suppliers CRUD, purchases list/create/get.

### Laboratory  -  `/lab`

Tests CRUD, requests list/create/get, `GET /requests/:id/report` (PDF),
`PATCH /requests/:id/status`, `PUT /requests/:id/items/:itemId/result`.

### Billing  -  `/billing`

`GET /summary`, invoices list/create/get/update, `POST /invoices/:id/payments`,
`PATCH /invoices/:id/cancel`, `GET /invoices/:id/pdf`, `GET /payments`.

### Inventory  -  `/inventory`

Items CRUD, `GET|POST /transactions`, vendors CRUD.

### Reports  -  `/reports`

`GET /summary`, `GET /patients-trend`, `GET /revenue-trend`, `GET /departments`, `GET /doctors`,
`GET /export?type=patients|revenue|departments|doctors&format=pdf|excel&from=…&to=…&groupBy=day|month|year`.

### Settings  -  `/settings`

`GET|PUT /hospital`, `GET|PUT /permissions`, `GET /roles`,
`GET /audit-logs`, `GET /audit-logs/filters`, `GET /backup` (JSON download).

---

## Getting started

### Prerequisites

- Node.js 18 or newer (20+ recommended)
- PostgreSQL 14 or newer
- npm 9+

### 1. Install dependencies

From the repository root:

```bash
npm install
```

This installs the root tooling and both workspaces.

### 2. Create the database

```bash
createdb -U postgres hms
```

Or with `psql`:

```sql
CREATE DATABASE hms;
```

### 3. Configure the API

```bash
cp server/.env.example server/.env
```

Edit `server/.env` with your PostgreSQL credentials and a long random `JWT_SECRET`.

### 4. Create tables and seed demo data

```bash
npm run db:setup     # applies server/src/db/schema.sql
npm run db:seed      # loads demo hospital, users and clinical data
```

`npm run db:reset` recreates the schema from scratch (destructive) but does not reseed; run `npm run db:seed` afterwards.

### 5. Run the app

```bash
npm run dev
```

- Frontend: <http://localhost:5173>
- API: <http://localhost:5000>
- Health check: <http://localhost:5000/api/health>

The Vite dev server proxies `/api` and `/uploads` to the API, so no CORS setup is needed in development.

### 6. Production build

```bash
npm run build        # builds client/dist
npm start            # runs the API (serve client/dist with your static host or reverse proxy)
```

For a single-server deployment, put Nginx/Caddy in front of the API, serve `client/dist`, and proxy `/api` and `/uploads` to Node.

---

## Environment variables

`server/.env.example`:

```env
# Server
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:5173

# PostgreSQL
DB_HOST=localhost
DB_PORT=5432
DB_NAME=hms
DB_USER=postgres
DB_PASSWORD=postgres

# Authentication
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRES_IN=8h

# Uploads
UPLOAD_DIR=uploads
MAX_UPLOAD_MB=5

# Hospital defaults (used by seed data)
SEED_ADMIN_EMAIL=admin@smc.local
SEED_PASSWORD=Password@123
```

Notes:

- `JWT_SECRET` must be changed in production. The server falls back to a development-only value if it is missing.
- `UPLOAD_DIR` is relative to the server working directory. Uploaded files are served at `/uploads/<file>`.
- `MAX_UPLOAD_MB` limits patient document uploads.
- The seed script uses `SEED_ADMIN_EMAIL` and `SEED_PASSWORD` for the administrator account; all demo accounts share `SEED_PASSWORD`.

> **Local development cluster used for this build:** this machine already had PostgreSQL on port `5432` with an unknown password, so the project was developed against an isolated cluster on **port 55432** with trust auth. If you are reusing that setup, set `DB_PORT=55432` and `DB_PASSWORD=` in `server/.env`. A normal installation should use `5432`.

---

## Seeded accounts and data

All demo accounts use the password **`Password@123`**.

| Role | Email |
| --- | --- |
| Administrator | `admin@smc.local` |
| Doctor | `doctor@smc.local` |
| Nurse | `nurse@smc.local` |
| Receptionist | `reception@smc.local` |
| Pharmacist | `pharmacy@smc.local` |
| Lab Technician | `lab@smc.local` |
| Accountant | `accounts@smc.local` |

The seed also creates additional doctors and nurses, departments, 14 patients, doctor schedules, appointments, wards/rooms/beds, admissions, OPD visits, prescriptions, medicines, suppliers, purchases, lab tests/requests, invoices/payments, inventory items/vendors/transactions, shifts, attendance, hospital settings, the permission matrix and initial audit events.

Seed data is idempotent in structure but intended for fresh databases. Re-running `db:seed` on an already seeded database will fail on unique constraints  -  use `db:reset` first.

---

## Scripts

Root:

| Script | Description |
| --- | --- |
| `npm run dev` | API (nodemon) + client (Vite) together |
| `npm run build` | Production build of the client |
| `npm start` | Run the API |
| `npm run db:setup` | Create database if missing and apply schema |
| `npm run db:seed` | Load demo data |
| `npm run db:reset` | Drop and recreate the schema |

Server (`npm run <script> -w server`): `dev`, `start`, `db:setup`, `db:seed`, `db:reset`.

Client (`npm run <script> -w client`): `dev`, `build`, `preview`.

---

## Security notes

- Passwords hashed with bcrypt (cost 10+); plaintext never stored or returned.
- JWTs signed with `JWT_SECRET` and expiring after `JWT_EXPIRES_IN` (default 8h).
- Every protected route uses `authenticate` plus `authorize(module, action)`.
- Login is rate limited; Helmet sets security headers; CORS is restricted to `CLIENT_URL`.
- All SQL uses parameterised queries. Dynamic sort columns are checked against an allow-list.
- Zod validates and coerces every request body, rejecting unknown or malformed payloads.
- Uploads are limited by size and MIME type and stored outside the client bundle.
- Errors return a safe message; stack traces are only logged server-side.
- React escapes rendered content by default; no `dangerouslySetInnerHTML` is used.
- Audit logs capture actor, module, action, entity, IP, user agent and structured details.

Before deploying: change `JWT_SECRET`, use a dedicated database user, enable TLS, set `NODE_ENV=production`, back up regularly, and place the API behind HTTPS.

---

## Design system

- **Palette** - navy `#0f1a2e` (navigation/hero), canvas `#f6f8fc` (workspace), white panels, blue `#3b74f6` primary accent, teal/cyan support accents, semantic green/amber/rose/blue states.
- **Type** - Manrope for UI/body and DM Sans for display headings, with system fallbacks.
- **Surfaces** - rounded 20-28px cards, light slate borders, soft shadows, subtle mesh/grid hero treatment on public pages.
- **Motion** - gentle fade/hover transitions (no heavy animation).
- **Data display** - clear tables, pill badges, stat cards, inline alerts, and readable empty states.
- **Accessibility** - visible focus rings, labelled inputs, keyboard-dismissible modals, and good contrast on dark/navy surfaces.

## Notes on this deployment

- The Vercel deployment is configured for the Express API as a serverless function and serves the Vite build as static assets.
- Patient document uploads are disabled on Vercel by default because the filesystem is ephemeral; use S3/Blob/object storage for persistent uploads in production.
- Demo data is seeded in the production Neon database (same demo accounts/password as local seed).

---

Built as a complete reference implementation: schema, API, UI, exports, permissions and demo data are all included and wired together.
