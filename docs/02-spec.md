# Specification

A concept project by Puneet Shukla. Not an official Intec Select product. All people, clients and numbers in it are made up.

## Parts
| Part | Technology | Job |
|---|---|---|
| `web` | Next.js | Screens. Talks to the API from the server only; the sign-in token stays in a cookie that scripts cannot read. |
| `api` | C#, ASP.NET Core, EF Core | Rules, permissions, uploads, reports |
| Database | SQL Server | Data, unique indexes, checks and the reporting view `vw_Placements` |

## Who can do what
| Role | People | Can |
|---|---|---|
| Director | founder, directors | everything, also accounts and the activity log |
| Operations | operations director | everything except accounts and the activity log |
| Consultant | consultants | see all records, change **own** vacancies and clients, see own invoices |
| Resourcer | resourcers | see all records, put candidates forward, import candidates, clean the data |

## Hiring stages
Submitted > Interview > Offer > Placed. Any live stage can end in Rejected. No stage can be skipped.
Placing a candidate fills the vacancy and rejects the others still in it, in one transaction.

## Numbers
| Name | Meaning |
|---|---|
| Fee, permanent | 20% of agreed yearly salary (assumption) |
| Fee, executive | 30% of agreed yearly salary (assumption) |
| Fee, contract | (charge - pay) x 20 days x months, with charge = pay / (1 - 15%) (assumption) |
| Fees | sum of fees for placements dated in the period |
| Forecast | expected fee of each live candidate x chance: Submitted 10%, Interview 30%, Offer 75% (assumption). Per vacancy only the best candidate counts, because one vacancy earns one fee. |
| Interviews per placement | interviews dated in the period / placements dated in the period |
| Time to fill | average days from vacancy opened to candidate placed |
| Target | monthly fee target of the consultant x months in the period |

## Candidate upload
CSV or Excel, at most 4 MB and 5,000 rows. Every row is checked and gets a reason if it is refused: missing or wrong value, email twice in the file,
email already in the system. Same name and job title with another email is a **warning**, because it may be the same person.
The file is checked again when it is saved, so nothing is trusted from the browser.

## Interviews, tasks and notes
An interview belongs to one candidate in one vacancy and is shown in UK time. Afterwards it gets a rating from 1 to 5 and the feedback of the client.
A task or a note can belong to a vacancy, a candidate or a client.

## Invoices
| Job | Invoices |
|---|---|
| Permanent, executive | one, on the first working day |
| Contract | one at the end of each month, in equal parts. The last one takes the pennies that are left. |

Draft, then Sent, then Paid. A sent invoice after its due date is overdue. The due date follows the payment days of the client. VAT is 20%.

## Best matches
Score out of 100: shared skills 70, same job title 20, same place 10. People who are already in this vacancy are left out.

## Client link
A random address, stored only as a hash, that stops after 7, 30 or 90 days or when somebody ends it. The client sees open jobs, steps, first names with
one letter, and interview times. Never contact details, pay or fees.

## Data quality
Counts missing phone numbers, skills, start dates and contacts, and open jobs with nobody in process. Possible double records have the same name or the
same phone number. Joining keeps the history of both. It is refused when both people are in the same vacancy.
Erasing a candidate removes the personal data and the CV. Past placements stay in the numbers without a name.

## Pages
Sign in, Dashboard, Pipeline, Calendar, Tasks, Vacancies, Candidates, Clients (each with a page for one record), Placements, Invoices, Reports & Export,
Analytics, Import Candidates, Data Quality, User & Access, Activity Log, Settings, and the page behind a client link.

Every list keeps its filters in the address, so Back, reload and a shared link work. Every page has a loading, an empty and an error state.
Actions that cannot be undone ask first. Below 1024 px the app changes to a phone layout with a tab bar.

A candidate has one state: Placed (has a placement), else In process (has a live stage), else Available.

## Online demo
Same API, with one SQLite database for each visitor instead of SQL Server. After each change the web part saves a signed copy (about 0.6 MB) in the
browser. Several servers share the newest copies through the cache of Vercel. If all of them lost it, the browser sends the copy back and the visitor continues. The copy is refused when its signature is wrong.
