import Image from "next/image";
import Link from "next/link";
import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from "react";
import { ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Info, SearchX } from "lucide-react";
import { cx } from "@/lib/cx";
import type { JobType, Stage, VacancyStatus } from "@/lib/types";

/* ---------- page frame ---------- */

type ScreenProps = {
  title: string; count?: ReactNode; text?: ReactNode; meta?: ReactNode; back?: { href: string; label: string };
  /** Buttons next to the title: one set for computers, one for the bar on phones. */
  actions?: ReactNode; phoneActions?: ReactNode;
  /** Replaces the title block on computers (detail pages, dashboard). */
  head?: ReactNode;
  children: ReactNode;
};

export function Screen({ title, count, text, meta, back, actions, phoneActions, head, children }: ScreenProps) {
  return (
    <>
      <header className="adm-topbar adm-glass lg:hidden print:hidden">
        <div className="adm-topbar-row">
          <div className="adm-topbar-lead">
            {back
              ? <Link href={back.href} aria-label={back.label} className="adm-icon-btn"><ChevronLeft size={22} strokeWidth={2} aria-hidden="true" /></Link>
              : <Link href="/" aria-label="Dashboard" className="ml-1 mr-1 grid h-9 place-items-center rounded-xl bg-white px-2 shadow-[inset_0_0_0_1px_rgba(15,23,41,0.10),0_2px_6px_-3px_rgba(15,23,41,0.2)]"><Image src="/logo.svg" alt="Intec Select" width={52} height={19} priority /></Link>}
          </div>
          <div className="adm-topbar-title">
            <div className="adm-ph" data-meta={meta ? "" : undefined}>
              <div className="adm-ph-text">
                <h1 className="adm-ph-title"><span>{title}</span>{count != null && <span className="adm-ph-count">{count}</span>}</h1>
                {meta && <p className="adm-ph-meta">{meta}</p>}
              </div>
            </div>
          </div>
          <div className="adm-topbar-actions">{phoneActions}</div>
        </div>
      </header>
      <div className="adm-content page-in lg:mx-auto lg:w-full lg:max-w-[1600px] lg:px-7 lg:py-7 xl:px-9 xl:py-8 2xl:px-10">
        <div className="max-lg:hidden print:block">
          {head ?? (
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="font-heading text-[25px] font-bold tracking-[-0.03em] text-secondary xl:text-[27px]">{title}</h1>
                  {count != null && <span className="inline-flex h-6 items-center rounded-full bg-primary/[0.08] px-2.5 text-[13px] font-semibold text-primary">{count}</span>}
                </div>
                {text && <p className="mt-1 max-w-[720px] text-[14px] leading-5 text-gray-500">{text}</p>}
              </div>
              {actions && <div className="flex shrink-0 items-center gap-2 print:hidden">{actions}</div>}
            </div>
          )}
        </div>
        {children}
        <footer className="mt-8 flex flex-col gap-1 pb-2 text-[12px] leading-4 text-gray-500 max-lg:text-center sm:flex-row sm:justify-between max-lg:sm:justify-center">
          <span>Concept project by Puneet Shukla, not an official Intec Select site.</span>
          <span>All people and numbers are made up.</span>
        </footer>
      </div>
    </>
  );
}

/** The solid button in the page head on computers. */
export const headButton = (primary = false) =>
  cx("inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-4 text-[14px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
    primary ? "border-primary bg-primary text-white shadow-[0_4px_14px_rgba(40,63,143,0.18)] hover:bg-primary-dark hover:text-white" : "border-gray-200 bg-white text-secondary shadow-[0_3px_12px_rgba(15,23,41,0.04)] hover:border-primary/30 hover:text-primary");

/** The round button in the bar on phones. */
export function BarLink({ href, label, icon, primary, download }: { href: string; label: string; icon: ReactNode; primary?: boolean; download?: boolean }) {
  const look = { "aria-label": label, title: label, className: "adm-icon-btn", "data-variant": primary ? "primary" : undefined };
  return download ? <a href={href} download {...look}>{icon}</a> : <Link href={href} {...look}>{icon}</Link>;
}

/* ---------- surfaces ---------- */

/** A panel. Glass on computers, solid white on phones. */
export function Panel({ title, text, icon, action, className, bodyClassName = "p-4 sm:p-5", children }: {
  title?: ReactNode; text?: ReactNode; icon?: ReactNode; action?: ReactNode; className?: string; bodyClassName?: string; children: ReactNode;
}) {
  return (
    <section className={cx("min-w-0 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm print:break-inside-avoid", className)}>
      {title && (
        <div className="flex min-h-[56px] items-center gap-2.5 border-b border-gray-100 px-4 py-2.5 sm:px-5">
          {icon && <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/[0.07] text-primary" aria-hidden="true">{icon}</span>}
          <div className="min-w-0 flex-1">
            <h2 className="text-[14px] font-semibold text-secondary max-lg:text-[15.5px]">{title}</h2>
            {text && <p className="mt-0.5 text-[13px] leading-[18px] text-gray-500">{text}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

/** Icon, label, number and a short explanation: the row above every list. */
export function StatRow({ items }: { items: { label: string; short: string; value: string; text: string; icon: ReactNode }[] }) {
  return (
    <>
      <div className="mt-5 grid grid-cols-4 gap-3 max-lg:hidden">
        {items.map((x) => (
          <div key={x.label} className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/[0.07] text-primary" aria-hidden="true">{x.icon}</span>
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-gray-500">{x.label}</p>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                  <span className="font-heading text-[22px] font-bold tracking-[-0.03em] text-secondary">{x.value}</span>
                  <span className="text-[13px] text-gray-500">{x.text}</span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="adm-card grid divide-x divide-[rgba(15,23,41,0.07)] lg:hidden" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((x) => (
          <div key={x.label} className="min-w-0 px-1.5 py-2.5 text-center">
            <p className="text-[19px] font-semibold leading-tight tracking-[-0.02em] text-secondary tabular-nums">{x.value}</p>
            <p className="mt-0.5 truncate text-[12px] font-medium text-gray-500">{x.short}</p>
          </div>
        ))}
      </div>
    </>
  );
}

/** Capital label, big number, small line: reports and analytics. */
export function Metric({ title, value, text, icon, accent }: { title: string; value: string; text?: ReactNode; icon?: ReactNode; accent?: boolean }) {
  return (
    <article className="min-w-0 rounded-xl border border-gray-200 bg-white p-3.5 shadow-sm sm:p-4">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] font-semibold uppercase tracking-[0.04em] text-gray-500 max-lg:text-[13px] max-lg:font-medium max-lg:normal-case max-lg:tracking-normal">{title}</p>
          <p className={cx("mt-1 break-words font-heading text-[22px] font-bold tracking-[-0.04em] sm:text-[25px]", accent ? "text-primary" : "text-secondary")}>{value}</p>
          {text && <p className="mt-1 truncate text-[12px] text-gray-500">{text}</p>}
        </div>
        {icon && <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/[0.07] text-primary max-lg:hidden" aria-hidden="true">{icon}</span>}
      </div>
    </article>
  );
}

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="min-w-0">
    <p className="text-[12px] font-semibold uppercase tracking-[0.045em] text-gray-500 max-lg:text-[13px] max-lg:font-medium max-lg:normal-case max-lg:tracking-normal">{label}</p>
    <p className="mt-1 break-words text-[14px] font-medium leading-5 text-gray-700">{children}</p>
  </div>
);

export const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0 rounded-lg border border-gray-100 bg-gray-50 px-3 py-2.5">
    <p className="text-[12px] font-medium text-gray-500">{label}</p>
    <p title={value} className="mt-1 text-[14px] font-semibold leading-5 text-secondary lg:truncate">{value}</p>
  </div>
);

export function Avatar({ name, big }: { name: string; big?: boolean }) {
  const letters = name.split(" ").filter((x) => /^\p{L}/u.test(x)).slice(0, 2).map((x) => x[0]?.toUpperCase()).join("") || "?";
  return big
    ? <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary text-[15px] font-semibold text-white shadow-sm sm:h-14 sm:w-14">{letters}</span>
    : <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/[0.08] text-[13px] font-semibold text-primary max-lg:h-9 max-lg:w-9 max-lg:rounded-full">{letters}</span>;
}

export const Meter = ({ percent, className }: { percent: number; className?: string }) => (
  <div className={cx("h-1.5 overflow-hidden rounded-full bg-gray-100", className)}><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} /></div>
);

/* ---------- status ---------- */

export type Tone = "success" | "warning" | "danger" | "info" | "neutral";
export const Badge = ({ tone, children, title, dot = true }: { tone: Tone; children: ReactNode; title?: string; dot?: boolean }) => (
  <span title={title} data-tone={tone} className={cx("badge adm-pill whitespace-nowrap", tone === "neutral" ? "bg-gray-100 text-gray-500" : `badge--${tone}`)}>
    {dot && <span className="adm-pill-dot lg:hidden" aria-hidden="true" />}{children}
  </span>
);

const statusTone: Record<VacancyStatus, Tone> = { Open: "success", Filled: "info", Closed: "neutral" };
export const VacancyBadge = ({ value }: { value: VacancyStatus }) => <Badge tone={statusTone[value]}>{value}</Badge>;
const stageTone: Record<Stage, Tone> = { Submitted: "neutral", Interview: "info", Offer: "warning", Placed: "success", Rejected: "danger" };
export const StageBadge = ({ value }: { value: Stage }) => <Badge tone={stageTone[value]}>{value}</Badge>;
export const TypeBadge = ({ value }: { value: JobType }) => <span className="inline-flex whitespace-nowrap rounded-full bg-primary/[0.08] px-2.5 py-0.5 text-[13px] font-semibold text-primary">{value}</span>;

/** Stage with a dot, as in the activity list. */
export function StageDot({ value }: { value: Stage }) {
  const look: Record<Stage, [string, string]> = {
    Submitted: ["bg-gray-100 text-gray-600", "bg-gray-400"], Interview: ["bg-primary/[0.08] text-primary", "bg-primary"], Offer: ["bg-amber-50 text-amber-700", "bg-amber-500"],
    Placed: ["bg-emerald-50 text-emerald-700", "bg-emerald-500"], Rejected: ["bg-red-50 text-red-700", "bg-red-500"],
  };
  return <span className={cx("inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-[12px] font-semibold", look[value][0])}><span className={cx("h-1.5 w-1.5 rounded-full", look[value][1])} />{value}</span>;
}

/* ---------- messages ---------- */

const noticeLook = { danger: "border-red-200 bg-red-50 text-red-700", success: "border-emerald-200 bg-emerald-50 text-emerald-800", info: "border-primary/20 bg-primary/[0.05] text-primary-dark" };
export function Notice({ tone = "danger", children, className }: { tone?: keyof typeof noticeLook; children: ReactNode; className?: string }) {
  const Icon = tone === "danger" ? CircleAlert : tone === "success" ? CircleCheck : Info;
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cx("fade-in flex items-start gap-2.5 rounded-xl border px-4 py-3 text-[14px] leading-5", noticeLook[tone], className)}>
      <Icon size={17} strokeWidth={2} aria-hidden="true" className="mt-0.5 shrink-0" /><div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function Empty({ title, children, icon, action }: { title: string; children?: ReactNode; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-lg bg-gray-100 text-gray-500" aria-hidden="true">{icon ?? <SearchX size={20} />}</span>
      <h2 className="mt-3 text-[14px] font-semibold text-secondary">{title}</h2>
      {children && <p className="mt-1 max-w-[320px] text-[14px] leading-5 text-gray-500">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export const Spinner = ({ className = "h-4 w-4" }: { className?: string }) => <span aria-hidden="true" className={cx("inline-block shrink-0 animate-spin rounded-full border-2 border-current/25 border-t-current", className)} />;

/** Button for dialogs and phone screens. */
export function Button({ variant = "secondary", busy, icon, children, className, disabled, type = "button", ...rest }: ComponentPropsWithoutRef<"button"> & { variant?: "primary" | "secondary" | "ghost" | "danger"; busy?: boolean; icon?: ReactNode }) {
  return <button {...rest} type={type} disabled={disabled || busy} aria-busy={busy || undefined} data-variant={variant} className={cx("adm-btn", className)}>{busy ? <Spinner /> : icon}{children}</button>;
}

/* ---------- pages of a list ---------- */

export function Pager({ page, size, total, href }: { page: number; size: number; total: number; href: (page: number) => string }) {
  const last = Math.max(1, Math.ceil(total / size));
  const start = last <= 5 ? 1 : page <= 2 ? 1 : page >= last - 1 ? last - 2 : page - 1;
  const middle = Array.from({ length: last <= 5 ? last : 3 }, (_, i) => start + i);
  const end = middle.at(-1)!;
  const step = (to: number, label: ReactNode, name?: string, off = false) => {
    const look = cx("grid h-8 min-w-8 place-items-center rounded-md border px-2 text-[14px] font-medium tabular-nums transition-colors max-lg:h-11 max-lg:min-w-11 max-lg:rounded-full",
      to === page && !name ? "border-primary bg-primary text-white hover:text-white" : "border-gray-200 bg-white text-gray-600 hover:border-primary/30 hover:text-primary max-lg:border-transparent");
    return off
      ? <span key={name} aria-hidden="true" className={cx(look, "cursor-not-allowed opacity-40")}>{label}</span>
      : <Link key={name ?? to} href={href(to)} scroll={false} aria-label={name ?? `Page ${to}`} aria-current={to === page && !name ? "page" : undefined} className={look}>{label}</Link>;
  };
  const gap = (key: string) => <span key={key} className="px-1 text-[14px] text-gray-500" aria-hidden="true">…</span>;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-gray-200 px-4 py-3 max-lg:px-3 max-lg:py-2">
      <Showing page={page} size={size} total={total} />
      <nav aria-label="Pages" className="flex items-center gap-1 max-lg:gap-0">
        {step(page - 1, <ChevronLeft size={16} />, "Previous page", page <= 1)}
        {start > 1 && step(1, 1)}{start > 2 && gap("a")}
        {middle.map((x) => step(x, x))}
        {end < last - 1 && gap("b")}{end < last && step(last, last)}
        {step(page + 1, <ChevronRight size={16} />, "Next page", page >= last)}
      </nav>
    </div>
  );
}

export function Showing({ page, size, total }: { page: number; size: number; total: number }) {
  const from = Math.min(total, (page - 1) * size + 1);
  return <p className="whitespace-nowrap text-[14px] text-gray-500"><span className="max-lg:hidden">Showing </span><b className="font-semibold text-secondary">{from}–{Math.min(total, page * size)}</b> of <b className="font-semibold text-secondary">{total.toLocaleString("en-GB")}</b></p>;
}

/** The small square buttons at the end of a table row. */
export const rowButton = "grid h-8 w-8 shrink-0 place-items-center rounded-md max-lg:h-10 max-lg:w-10 max-lg:rounded-full border border-gray-200 bg-white text-gray-500 transition-colors hover:border-primary/30 hover:bg-primary/[0.05] hover:text-primary";

/* ---------- loading ---------- */

export const Bone = ({ className, style }: { className?: string; style?: CSSProperties }) => <span aria-hidden="true" style={style} className={cx("block animate-pulse rounded bg-gray-200/70", className)} />;
const box = "rounded-xl border border-gray-200 bg-white shadow-sm";

export function ListLoading({ title }: { title: string }) {
  return (
    <Screen title={title}>
      <div role="status"><span className="sr-only">Loading</span>
        <div className="mt-5 grid grid-cols-4 gap-3 max-lg:mt-0 max-lg:grid-cols-1">
          {[0, 1, 2, 3].map((x) => <div key={x} className={cx(box, "p-4", x > 0 && "max-lg:hidden")}><Bone className="h-3 w-24" /><Bone className="mt-3 h-6 w-16" /></div>)}
        </div>
        <div className={cx(box, "mt-5 p-4 max-lg:mt-3")}><Bone className="h-11 w-full" /><Bone className="mt-3 h-8 w-1/2" /></div>
        <div className={cx(box, "mt-5 divide-y divide-gray-100 max-lg:mt-3")}>
          {[0, 1, 2, 3, 4, 5, 6].map((x) => <div key={x} className="flex items-center gap-3 p-4"><Bone className="h-9 w-9 !rounded-lg" /><div className="flex-1"><Bone className="h-3.5 w-1/3" /><Bone className="mt-2 h-3 w-1/2" /></div><Bone className="h-6 w-20 !rounded-full" /></div>)}
        </div>
      </div>
    </Screen>
  );
}

export function PageLoading({ title }: { title: string }) {
  return (
    <Screen title={title}>
      <div role="status"><span className="sr-only">Loading</span>
        <div className="mt-5 grid gap-4 max-lg:mt-0 lg:grid-cols-5">
          <div className={cx(box, "h-[230px] p-5 lg:col-span-3")}><Bone className="h-5 w-28" /><Bone className="mt-4 h-7 w-1/2" /><Bone className="mt-8 h-2 w-full" /><Bone className="mt-8 h-12 w-full !rounded-full" /></div>
          <div className="grid grid-cols-2 gap-3 lg:col-span-2">{[0, 1, 2, 3].map((x) => <div key={x} className={cx(box, "p-4")}><Bone className="h-6 w-14" /><Bone className="mt-2 h-3 w-24" /></div>)}</div>
        </div>
        <div className={cx(box, "mt-5 h-[320px] p-5")}><Bone className="h-4 w-32" /><div className="mt-6 flex h-[220px] items-end gap-2">{[55, 78, 48, 88, 65, 95, 70].map((x) => <Bone key={x} className="flex-1" style={{ height: `${x}%` }} />)}</div></div>
      </div>
    </Screen>
  );
}
