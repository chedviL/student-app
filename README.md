# Student Management System

A web system that runs the daily work of a yeshiva office: student records, tuition billing, engagements and alumni. It is in production and used by the office staff, and it is developed around their requests.

The interface is in Hebrew, right to left, and works on desktop and mobile.

![Student list](docs/students.png)
![Payments overview](docs/payments.png)

*All names and amounts in the screenshots are fictional.*

## What it does

- **Student records:** search, individual and group editing, Excel export.
- **Tuition:** automatic monthly charges in shekels and dollars, manual payments, balances and full history for each student.
- **Engagements:** Hebrew wedding dates, which also set the planned leaving date.
- **Alumni:** students move to the alumni list immediately or on a scheduled date, together with their payment history.
- **AI assistant:** answers questions about students, tuition and debts in plain Hebrew. Read only, with the permissions of the person asking.
- **Alerts:** missing billing details, or a scheduled job that did not run.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router, CSS |
| Database and login | Supabase (PostgreSQL, Auth, Realtime) |
| AI assistant | Supabase Edge Function, OpenAI tool calling |
| Scheduled jobs | `pg_cron` and PL/pgSQL functions |
| Tests | Vitest, Testing Library, Playwright |
| Hosting | Vercel |

## How it is built

```mermaid
flowchart LR
  P[Pages] --> C[Shared state]
  P --> A[API layer]
  C --> A
  A --> D[(PostgreSQL)]
  J[Scheduled jobs] --> D
  D -- live updates --> C
```

| Folder | Contents |
|---|---|
| `src/pages` | One file per screen |
| `src/components` | Reusable parts of screens |
| `src/router` | Addresses and login protection |
| `src/context` | Shared state: login, students, alumni, messages |
| `src/api` | All reads and writes to the database |
| `src/utils` | Rules and calculations: dates, balances, search |
| `src/test` | Unit and integration tests |
| `supabase` | SQL: tables, permissions, functions, migrations and rollbacks |

## Design decisions

- **A month is never charged twice.** A unique index allows one automatic charge per student per month, so running the job again is safe.
- **Payments are cancelled, not deleted.** The office cancels a payment with a reason, and the record keeps who did it and when.
- **Balances are calculated, not stored.** A database view sums the active transactions, so a balance cannot drift from its history.
- **The database enforces access.** Row Level Security blocks anyone who is not logged in, and payments can be changed only through dedicated functions.
- **Tuition changes are logged,** with the old value, the new value and the user.

## Running locally

Requires Node.js and a Supabase project.

```bash
git clone https://github.com/chedviL/student-app.git
cd student-app
npm install
cp .env.example .env
npm run dev
```

Before `npm run dev`, fill in `.env` with your Supabase project address and public (anon) key. The files in `supabase/` record how the database developed; they are not a one-step installation script.

## Checks

```bash
npm test         # unit tests
npm run build    # type check and production build
```

## About the development

I defined the requirements with the office staff, made the product decisions, tested the system and brought it to production. The code was written with the help of AI coding tools.
