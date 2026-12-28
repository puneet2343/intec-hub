// The shapes the C# API sends. Dates are "2026-12-28".
export type Role = "Director" | "Operations" | "Consultant" | "Resourcer";
export type JobType = "Permanent" | "Contract" | "Executive";
export type Stage = "Submitted" | "Interview" | "Offer" | "Placed" | "Rejected";
export type VacancyStatus = "Open" | "Filled" | "Closed";
export type Workplace = "OnSite" | "Hybrid" | "Remote";

export type Person = { id: number; userName: string; name: string; jobTitle: string; role: Role };
export type Period = { from: string; to: string };
export type Page<T> = { items: T[]; total: number; pageNumber: number; pageSize: number };
export type Option = { id: number; name: string };
export type SkillOption = Option & { area: string };
export type Options = { areas: string[]; clients: Option[]; consultants: Option[]; team: Option[]; skills: SkillOption[] };

export type Totals = { fees: number; placements: number; submissions: number; interviews: number; interviewsPerPlacement: number | null; daysToFill: number | null };
export type ConsultantRow = { id: number; name: string; fees: number; placements: number; target: number };
export type AmountRow = { name: string; amount: number; count: number };
export type ChartPoint = { label: string; fullLabel: string; value: number };
export type Dashboard = {
  period: Period; now: Totals; before: Totals | null; target: number; forecast: number; openVacancies: number;
  trendUnit: "day" | "week" | "month"; trend: ChartPoint[]; consultants: ConsultantRow[]; areas: AmountRow[]; types: AmountRow[];
  stages: { stage: Stage; count: number; chance: number }[];
  recent: { vacancyId: number; candidate: string; title: string; client: string; stage: Stage; on: string }[];
  attention: { vacancyId: number; reference: string; title: string; client: string; consultant: string; reason: string; days: number }[];
};

export type VacancyRow = {
  id: number; reference: string; title: string; client: string; consultant: string; type: JobType; area: string; location: string;
  workplace: Workplace; payFrom: number; payTo: number; openedOn: string; status: VacancyStatus; candidates: number;
};
export type Card = { id: number; candidateId: number; name: string; jobTitle: string; location: string; stage: Stage; changedOn: string; agreedPay: number | null; fee: number | null; startsOn: string | null; interviewAtUtc: string | null; version: string };
export type Vacancy = Omit<VacancyRow, "candidates"> & {
  clientId: number; consultantId: number; industry: string; months: number | null; outsideIr35: boolean | null; closedOn: string | null; expectedFee: number; canMove: boolean; canSubmit: boolean; canEdit: boolean;
  description: string | null; closedReason: string | null; skills: Option[]; version: string; cards: Card[];
};
export type Candidate = { id: number; name: string; email: string; jobTitle: string; area: string; location: string; createdOn: string; live: number; placed: boolean };
export type CandidateState = "Available" | "InProcess" | "Placed";
export type CandidateDetail = Omit<Candidate, "live" | "placed"> & {
  firstName: string; lastName: string; phone: string | null; availableFrom: string | null; summary: string | null; erased: boolean; skills: Option[];
  cv: { fileName: string; size: number; uploadedBy: string; uploadedAtUtc: string } | null; state: CandidateState; fromUpload: boolean;
  history: { vacancyId: number; reference: string; title: string; client: string; stage: Stage; submittedOn: string; changedOn: string }[];
};
export type VacancyCounts = { open: number; filled: number; closed: number };
export type CandidateCounts = { available: number; inProcess: number; placed: number };
export type Client = { id: number; name: string; industry: string; owner: string; open: number; placements: number; fees: number };
export type TeamMember = Person & { firstName: string; lastName: string; isActive: boolean; monthlyTarget: number };
export type Report = {
  period: Period; available: Period; totals: Totals; consultants: ConsultantRow[]; areas: AmountRow[]; types: AmountRow[];
  months: { month: string; placements: number; fees: number; changePercent: number | null }[];
};
export type RowMessage = { row: number; name: string; email: string; reason: string };
export type ImportPreview = { fileName: string; valid: number; rejectedCount: number; warningCount: number; rejected: RowMessage[]; warnings: RowMessage[] };
export type ImportRow = { id: number; fileName: string; uploadedBy: string; uploadedAtUtc: string; rowsSaved: number; rowsRejected: number };

export type Subject = "Candidate" | "Vacancy" | "Client";
export type Match = { id: number; name: string; jobTitle: string; location: string; availableFrom: string | null; live: number; matching: string[]; sameTitle: boolean; near: boolean; score: number };
export type InterviewKind = "Phone" | "Video" | "InPerson";
export type Interview = {
  id: number; startsAtUtc: string; minutes: number; kind: InterviewKind; place: string | null; status: "Planned" | "Done" | "Cancelled"; rating: number | null; feedback: string | null;
  candidateId: number; candidate: string; vacancyId: number; reference: string; title: string; client: string; consultantId: number; consultant: string; canEdit: boolean;
};
export type PipelineCard = {
  id: number; candidateId: number; name: string; jobTitle: string; vacancyId: number; reference: string; title: string; client: string; consultant: string; type: JobType;
  payFrom: number; payTo: number; months: number | null; stage: Stage; changedOn: string; interviewAtUtc: string | null; expectedFee: number; canMove: boolean; version: string;
};
export type NoteKind = "Note" | "Call" | "Email" | "Meeting";
export type Note = { id: number; kind: NoteKind; text: string; author: string; atUtc: string; mine: boolean };
export type TaskView = "Overdue" | "Today" | "Later" | "Done";
export type Task = { id: number; title: string; dueOn: string; doneOn: string | null; assigneeId: number; assignee: string; createdBy: string; on: Subject | null; onId: number | null; onName: string | null; canEdit: boolean };
export type TaskCounts = { overdue: number; today: number; later: number; done: number };
export type SearchRow = { on: Subject; id: number; name: string; text: string };
export type Notification = { kind: "Interview" | "Result" | "Task" | "Offer" | "Contract" | "Invoice"; title: string; text: string; on: Subject | null; onId: number | null; atUtc: string | null };
export type PlacementView = "Starting" | "Working" | "Ending" | "Finished";
export type Placement = {
  id: number; candidateId: number; candidate: string; vacancyId: number; reference: string; title: string; client: string; consultant: string; type: JobType;
  agreedPay: number; fee: number; placedOn: string; startsOn: string; endsOn: string | null;
};
export type InvoiceStatus = "Draft" | "Sent" | "Paid";
export type InvoiceView = "Draft" | "Sent" | "Overdue" | "Paid";
export type Invoice = { id: number; number: string; client: string; candidate: string; text: string; amount: number; issuedOn: string; dueOn: string; paidOn: string | null; status: InvoiceStatus; overdue: boolean };
export type InvoiceSum = { count: number; amount: number };
export type InvoiceTotals = { draft: InvoiceSum; sent: InvoiceSum; overdue: InvoiceSum; paid: InvoiceSum };
export type InvoiceDetail = Invoice & { clientId: number; clientLocation: string | null; vacancyId: number; reference: string; title: string; consultant: string; vat: number; total: number; canEdit: boolean };
export type ClientDetail = {
  id: number; name: string; industry: string; location: string | null; website: string | null; paymentDays: number; ownerId: number; owner: string; canEdit: boolean;
  open: number; total: number; placements: number; fees: number; unpaid: number;
  contacts: { id: number; name: string; jobTitle: string; email: string; phone: string | null }[];
  vacancies: { id: number; reference: string; title: string; type: JobType; status: VacancyStatus; openedOn: string; candidates: number }[];
  links: { id: number; createdBy: string; createdAtUtc: string; expiresAtUtc: string; lastOpenedAtUtc: string | null }[];
};
export type QualityCheck = { key: string; name: string; text: string; problems: number; total: number };
export type DuplicatePerson = { id: number; name: string; email: string; phone: string | null; jobTitle: string; location: string; createdOn: string; vacancies: number };
export type LogRow = { id: number; atUtc: string; userName: string; area: string; entityId: number | null; text: string };
export type SharedPage = {
  client: string; consultant: string; expiresAtUtc: string; filledThisYear: number;
  vacancies: { reference: string; title: string; type: JobType; location: string; openedOn: string; submitted: number; interview: number; offer: number; people: { name: string; jobTitle: string; stage: Stage; interviewAtUtc: string | null }[] }[];
};
