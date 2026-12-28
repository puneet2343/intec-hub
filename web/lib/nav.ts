import { Activity, BriefcaseBusiness, Building2, CalendarDays, ChartColumnBig, ChartSpline, CircleCheckBig, Handshake, Kanban, LayoutDashboard, ReceiptText, ShieldCheck, Sparkles, Upload, Users, type LucideIcon } from "lucide-react";
import type { Role, Subject } from "./types";

type Item = { name: string; short: string; href: string; icon: LucideIcon; group: string; /** One of the four tabs on a phone. */ tab?: boolean; roles?: Role[] };

const all: Item[] = [
  { name: "Dashboard", short: "Dashboard", href: "/", icon: LayoutDashboard, group: "Work", tab: true },
  { name: "Pipeline", short: "Pipeline", href: "/pipeline", icon: Kanban, group: "Work" },
  { name: "Calendar", short: "Calendar", href: "/calendar", icon: CalendarDays, group: "Work" },
  { name: "Tasks", short: "Tasks", href: "/tasks", icon: CircleCheckBig, group: "Work", tab: true },
  { name: "Vacancies", short: "Vacancies", href: "/vacancies", icon: BriefcaseBusiness, group: "Records", tab: true },
  { name: "Candidates", short: "Candidates", href: "/candidates", icon: Users, group: "Records", tab: true },
  { name: "Clients", short: "Clients", href: "/clients", icon: Building2, group: "Records" },
  { name: "Placements", short: "Placements", href: "/placements", icon: Handshake, group: "Money" },
  { name: "Invoices", short: "Invoices", href: "/invoices", icon: ReceiptText, group: "Money", roles: ["Director", "Operations", "Consultant"] },
  { name: "Reports & Export", short: "Reports", href: "/reports", icon: ChartColumnBig, group: "Insight" },
  { name: "Analytics", short: "Analytics", href: "/analytics", icon: ChartSpline, group: "Insight" },
  { name: "Import Candidates", short: "Import", href: "/upload", icon: Upload, group: "Data", roles: ["Director", "Operations", "Resourcer"] },
  { name: "Data Quality", short: "Quality", href: "/quality", icon: Sparkles, group: "Data", roles: ["Director", "Operations", "Resourcer"] },
  { name: "User & Access", short: "Access", href: "/team", icon: ShieldCheck, group: "Admin", roles: ["Director"] },
  { name: "Activity Log", short: "Log", href: "/log", icon: Activity, group: "Admin", roles: ["Director"] },
];

export const navFor = (role: Role) => all.filter((x) => !x.roles || x.roles.includes(role));
export const groupsFor = (role: Role) => [...Map.groupBy(navFor(role), (x) => x.group)];
export const isActive = (href: string, path: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));
const pages: Record<Subject, string> = { Candidate: "candidates", Vacancy: "vacancies", Client: "clients" };
export const linkTo = (on: Subject, id: number) => `/${pages[on]}/${id}`;
