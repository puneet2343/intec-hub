# Intec Hub

A recruitment system: vacancies, candidates, clients, interviews, placements, invoices and reports in one place.
C# and SQL Server behind it, Next.js in front.

**[Open the live demo](https://intec-hub.vercel.app)**: choose who you are, press Sign in. Nothing to install.

> **Concept project by Puneet Shukla, not an official Intec Select site.** The logo belongs to its owner and shows how the system could look for
> the company. All people, clients and numbers are made up.

![The dashboard of a director](docs/images/dashboard.jpg)

**Contents:** [What it does](#what-it-does) · [Try it in five minutes](#try-it-in-five-minutes) · [Roles](#roles) · [How it is built](#how-it-is-built) ·
[Rules](#rules) · [Run it](#run-it-on-your-computer) · [Tests](#tests) · [Online demo](#online-demo) · [API](#api) · [Security](#security) · [Limits](#limits)

## What it does

| Page | What it is for |
|---|---|
| Dashboard | Fees against target, forecast, next interviews, tasks, and what needs attention |
| Pipeline | Everybody who is in a process now. Drag a card one step to the right, or use its button |
| Calendar | Interviews in UK time, with rating and feedback afterwards |
| Tasks | Follow-ups on a vacancy, candidate or client, for yourself or a colleague |
| Vacancies | Filters, Excel, pay range, skills, expected fee, and the best matching candidates with a score |
| Candidates | Search, history, CV, skills, notes, GDPR erase, duplicate check |
| Clients | Contacts, jobs, fees, unpaid invoices, and a private progress link for the client |
| Placements | Who started where, contracts that end soon, IR35 status |
| Invoices | Made by each placement, late ones first, print or PDF, Excel |
| Reports & Export | Any period and consultant, compared with the period before, on screen, paper or in Excel |
| Analytics | Fees by month, area, type and consultant, and the way from put forward to placed |
| Import Candidates | CSV or Excel. Each row is checked before anything is saved |
| Data Quality | Missing phone numbers, skills and dates, jobs with nobody in process, double records to join |
| User & Access, Activity Log | Accounts, roles, targets, and who changed what |

`Ctrl K` finds any person, job or client. Every page has its own phone layout.

| | |
|---|---|
| ![Pipeline](docs/images/pipeline.jpg) | ![Vacancy with best matches](docs/images/vacancy.jpg) |
| ![Calendar](docs/images/calendar.jpg) | ![Invoices](docs/images/invoices.jpg) |
| ![Report](docs/images/reports.jpg) | ![Data quality](docs/images/quality.jpg) |

<p>
  <img src="docs/images/ph1.jpg" width="24%" alt="Dashboard on a phone"> <img src="docs/images/ph2.jpg" width="24%" alt="Pipeline on a phone">
  <img src="docs/images/ph3.jpg" width="24%" alt="Calendar on a phone"> <img src="docs/images/ph4.jpg" width="24%" alt="Tasks on a phone">
</p>

## Try it in five minutes

1. Choose **Sara, Consultant**, and press Sign in.
2. Open **Pipeline** and drag a card from Submitted to Interview.
3. Open a vacancy, look at **Best matches** and press Add.
4. Press `Ctrl K`, type `bank`, press Enter.
5. Log out, choose **Amara, Founder**, and open **Activity Log**: it shows what Sara did.

The demo password is always `firstname@intec`, for example `sara@intec`.

## Roles

| Role | May |
|---|---|
| Director | everything, including accounts and the activity log |
| Operations | everything except accounts and the log |
| Consultant | see all records, change **own** vacancies and clients, see own invoices |
| Resourcer | see all records, put candidates forward, import lists, clean the data |

The API checks these rules on every request. The screens only hide what would be refused.

## How it is built

```mermaid
flowchart LR
  B[Browser] -->|pages and actions| W[Next.js server]
  W -->|sign-in token, server to server| A[ASP.NET Core API]
  A --> D[(SQL Server)]
```

| Part | Technology |
|---|---|
| `web` | Next.js 16, React 19, TypeScript, Tailwind CSS 4, Recharts |
| `api/IntecHub.Api` | C#, ASP.NET Core on .NET 10, EF Core 10, ClosedXML, CsvHelper |
| `api/IntecHub.Tests` | xUnit, against the real API and a real database |
| Database | SQL Server: 15 main tables, unique indexes, checks, and the reporting view `vw_Placements` |

```
api/IntecHub.Api
  Domain/     rules without a database: pipeline steps, fees, invoices, import checks
  Features/   one file for each part of the API
  Data/       tables, migrations, made-up data, the demo database
web
  app/        pages; (app) needs a sign-in, share/ is the page of the client
  components/ parts that several pages use
  lib/        calls to the API, server actions, dates and money
docs          research and specification
```

The browser never talks to the API. The sign-in token stays in a cookie that scripts cannot read.
Why it is built this way: [research](docs/01-research.md) and [specification](docs/02-spec.md).

## Rules

- **Steps:** Submitted, Interview, Offer, Placed. No step can be skipped. Any live step can end in Rejected.
- **Placing** a person fills the vacancy, rejects the others and makes the invoices, all in one transaction. The database allows one placement for each vacancy.
- **Fees:** 20% of the yearly salary for permanent and 30% for executive jobs. Contracts earn (charge − pay) × 20 days × months, with a 15% margin. These rates are assumptions.
- **Invoices:** one for a permanent job, one a month for a contract. The parts always add up to the fee, to the penny.
- **Match score:** skills 70, same job title 20, same place 10.
- **Two people change one record:** the second one is told, and nothing is overwritten.

## Run it on your computer

Needs the [.NET 10 SDK](https://dotnet.microsoft.com/download), Node.js 20.9 or newer, and SQL Server LocalDB (Windows).

1. Create `api/IntecHub.Api/appsettings.Development.json`. Git ignores this file.
   ```json
   { "Jwt": { "Key": "write at least 32 random characters here" } }
   ```
2. Start the API. The first start creates the database and two years of made-up work.
   ```
   dotnet run --project api/IntecHub.Api -- --environment Development --urls http://localhost:5090
   ```
3. Start the screens in a second terminal, then open http://localhost:3000.
   ```
   cd web
   copy .env.example .env.local
   npm install
   npm run dev
   ```

**Without SQL Server** (also on Mac and Linux): set `Demo__Enabled=true` for the API and `DEMO=1` for the web part. It then runs like the online demo.

## Tests

```
dotnet test IntecHub.slnx
```

117 tests: 73 on SQL Server, 36 of them again on SQLite, and 8 for the demo mode. They cover the rules, the roles, the numbers in the reports and the
imports, through the real API. They use a throwaway LocalDB database.

For the screens: `npx tsc --noEmit`, `npx eslint .` and `npm run build` in `web`.

## Online demo

The demo runs the same C# API, in a container on Vercel. Only the storage differs: visitors must not see each other's changes, so each one gets an own
SQLite copy of the made-up data. The browser keeps this copy in IndexedDB. If the servers were asleep and lost it, the browser hands it back.

Several servers can run at the same time, so the API sends the new copy together with the answer to every change, and the web part keeps it for a
while in the shared cache of Vercel. A server that does not know the visitor gets the copy in front of the next request. The copy is signed, so the
API refuses one that somebody changed by hand. **Settings, Start again** brings fresh data.

| Setting | Part | Meaning |
|---|---|---|
| `API_URL` | web | Address of the API. On Vercel it is filled in by `vercel.json` |
| `DEMO` | web | `1` turns the demo mode on. Also needed while building |
| `Demo__Enabled` | api | `true` uses SQLite. The container sets it |
| `Jwt__Key` | api | Secret of at least 32 characters |
| `PORT` | api | Port of the container, `8080` |
| `ConnectionStrings__Default` | api | SQL Server. Not used in the demo |

Deploy with `vercel deploy --prod` from the main folder. `vercel.json` builds both parts, and only the web part can be reached from outside.

## API

All addresses start with `/api` and need `Authorization: Bearer <token>`, except the sign-in and the client link. Lists return ten rows at a time.

| Area | Addresses |
|---|---|
| Sign-in | `POST /auth/login`, `GET /auth/me`, `POST /auth/password` |
| Vacancies | `GET POST /vacancies`, `GET PUT /vacancies/{id}`, `GET /vacancies/{id}/matches`, `POST /vacancies/{id}/submissions`, `/close`, `/reopen` |
| Pipeline | `GET /pipeline`, `POST /submissions/{id}/move` |
| Interviews | `GET /interviews`, `POST /submissions/{id}/interviews`, `PUT /interviews/{id}`, `POST /interviews/{id}/done`, `/cancel` |
| Candidates | `GET POST /candidates`, `GET PUT /candidates/{id}`, `GET POST DELETE /candidates/{id}/cv`, `POST /candidates/{id}/erase` |
| Clients | `GET POST /clients`, `GET PUT /clients/{id}`, `POST /clients/{id}/contacts`, `POST /clients/{id}/share`, `GET /public/share/{token}` |
| Work | `/tasks`, `/notes`, `/notices`, `/search` |
| Money | `GET /placements`, `GET /invoices`, `POST /invoices/{id}/send`, `/pay` |
| Numbers | `GET /dashboard`, `GET /reports`, and `/excel` for vacancies, candidates, invoices and reports |
| Data | `POST /imports/candidates/check`, `POST /imports/candidates`, `GET /quality`, `POST /quality/merge` |
| Accounts | `/team`, `/log` (directors) |

## Security

- Passwords are stored as hashes. Eight wrong tries in a minute stop the sign-in for that minute.
- A session ends after 8 hours. A new password or a switched-off account ends all sessions at once.
- Client links are random, stored only as a hash, stop after 7, 30 or 90 days, and never show contact details or fees.
- CVs are checked by their content, not only by their name. Text that Excel would run as a formula is refused.
- The secret key is never in this repository. The API does not start without one.

## Limits

- The fee, margin and forecast rates are assumptions, not figures of a real company.
- It does not send emails. "Write an email" opens your own mail program.
- In the online demo a client link works only in the browser that made it, because the data stays there. A CV may have 1 MB there, and 4 MB otherwise.

## Contact

Puneet Shukla · [LinkedIn](https://linkedin.com/in/puneet-shukla-72b915225) · puneetshukla042@gmail.com
