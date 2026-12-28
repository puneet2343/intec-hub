"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Bell, ChevronRight, Ellipsis, LogOut, Search, Settings } from "lucide-react";
import { signOut } from "@/lib/actions";
import { cx } from "@/lib/cx";
import { initials } from "@/lib/format";
import { groupsFor, isActive, navFor } from "@/lib/nav";
import type { Notification, Person } from "@/lib/types";
import { Dialog, DialogActions, DialogHeader } from "./dialog";
import { NoticesDialog, SearchDialog } from "./finder";
import { Toaster } from "./toast";
import { Button } from "./ui";

const line = { fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", strokeWidth: 1.9, "aria-hidden": true } as const;
const exit = "M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1";

/** Pages ask for the search or the notifications with this, because both live in the frame around the page. */
export const openFrame = (what: "search" | "notices") => window.dispatchEvent(new CustomEvent("hub:open", { detail: what }));

export function Shell({ user, notices }: { user: Person; notices: Notification[] }) {
  const [asking, setAsking] = useState(false);
  const [open, setOpen] = useState<"search" | "notices" | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen("search"); } };
    const onAsk = (e: Event) => setOpen((e as CustomEvent<"search" | "notices">).detail);
    window.addEventListener("keydown", onKey);
    window.addEventListener("hub:open", onAsk);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("hub:open", onAsk); };
  }, []);
  const frame = { user, notices: notices.length, onLogOut: () => setAsking(true), onSearch: () => setOpen("search"), onBell: () => setOpen("notices") };
  return (
    <>
      <Sidebar {...frame} />
      <PhoneNav {...frame} />
      <SearchDialog open={open === "search"} onClose={() => setOpen(null)} />
      <NoticesDialog open={open === "notices"} onClose={() => setOpen(null)} items={notices} />
      <Toaster />
      <LogOutDialog open={asking} onClose={() => setAsking(false)} name={user.name} />
    </>
  );
}

type Frame = { user: Person; notices: number; onLogOut: () => void; onSearch: () => void; onBell: () => void };

function BellButton({ count, onClick, className }: { count: number; onClick: () => void; className: string }) {
  return (
    <button type="button" onClick={onClick} aria-haspopup="dialog" aria-label={count ? `Notifications, ${count} new` : "Notifications"} title="Notifications" className={className}>
      <Bell size={17} aria-hidden="true" />{count > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">{count > 99 ? "99+" : count}</span>}
    </button>
  );
}

function Sidebar({ user, notices, onLogOut, onSearch, onBell }: Frame) {
  const path = usePathname();
  return (
    <aside aria-label="Main navigation" className="lg-chrome fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r max-lg:hidden xl:w-[256px] print:hidden">
      <div className="shrink-0 px-5 pb-3 pt-5">
        <Link href="/" className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors duration-200 hover:bg-gray-50 active:scale-[0.99]">
          <Image src="/logo.svg" alt="Intec Select" width={98} height={36} priority />
          <span className="h-6 w-px bg-gray-300" aria-hidden="true" />
          <span className="font-heading text-[14px] font-bold tracking-[-0.02em] text-secondary">Hub</span>
        </Link>
      </div>
      <div className="mx-5 h-px shrink-0 bg-gray-100" />
      <div className="flex shrink-0 gap-2 px-4 pt-4">
        <button type="button" onClick={onSearch} aria-haspopup="dialog" className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 text-[13px] font-medium text-gray-500 transition-colors hover:border-primary/40 hover:text-primary">
          <Search size={15} aria-hidden="true" /><span className="flex-1 text-left">Search</span><kbd className="rounded-md border border-gray-200 bg-gray-50 px-1.5 py-0.5 font-[inherit] text-[11px] font-semibold text-gray-500">Ctrl K</kbd>
        </button>
        <BellButton count={notices} onClick={onBell} className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-gray-200 bg-white text-gray-500 transition-colors hover:border-primary/40 hover:text-primary" />
      </div>
      <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-2 [scrollbar-width:thin]">
        {groupsFor(user.role).map(([group, items]) => (
          <div key={group} className="pt-3">
            <p className="px-3.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-gray-500">{group}</p>
            {items.map((x) => {
              const active = isActive(x.href, path);
              return (
                <Link key={x.href} href={x.href} aria-current={active ? "page" : undefined}
                  className={cx("group relative flex h-10 items-center gap-2.5 overflow-hidden rounded-xl px-3 text-sm font-medium transition-all duration-200", active ? "bg-primary/[0.07] text-primary" : "text-gray-500 hover:bg-gray-50 hover:text-secondary")}>
                  <span className={cx("absolute bottom-2 left-0 top-2 w-[3px] rounded-r-full bg-primary transition-all duration-200", active ? "scale-y-100 opacity-100" : "scale-y-50 opacity-0")} />
                  <span className={cx("grid h-7 w-7 shrink-0 place-items-center transition-colors duration-200", active ? "text-primary" : "text-gray-400 group-hover:text-secondary")}><x.icon size={18} strokeWidth={1.9} aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1 truncate">{x.name}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="shrink-0 border-t border-gray-100 bg-white px-4 py-3">
        <Link href="/settings" title="Your settings" className="mb-2 flex min-w-0 items-center gap-3 rounded-xl bg-gray-50 p-2.5 transition-colors hover:bg-primary/[0.05]">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-white" aria-hidden="true">{initials(user.name)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-secondary">{user.name}</p>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="truncate text-[12px] font-medium text-gray-500">@{user.userName}</span>
              <span className="shrink-0 rounded bg-primary/10 px-1.5 text-[11px] font-bold uppercase tracking-wider text-primary">{user.role}</span>
            </div>
          </div>
          <Settings size={16} aria-hidden="true" className="shrink-0 text-gray-400" />
        </Link>
        <button type="button" onClick={onLogOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-500 transition-colors duration-200 hover:bg-red-50 hover:text-red-600">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg"><svg className="h-[18px] w-[18px]" {...line}><path strokeLinecap="round" strokeLinejoin="round" d={exit} /></svg></span>
          Log out
        </button>
      </div>
    </aside>
  );
}

function PhoneNav({ user, notices, onLogOut, onSearch, onBell }: Frame) {
  const path = usePathname();
  const [more, setMore] = useState(false);
  const [typing, setTyping] = useState(false);
  const items = navFor(user.role);
  const tabs = items.filter((x) => x.tab);
  const other = items.filter((x) => !x.tab);
  const then = (work: () => void) => { setMore(false); work(); };
  // The bar steps aside while the keyboard is up.
  useEffect(() => {
    const isText = (x: EventTarget | null) => x instanceof HTMLTextAreaElement || (x instanceof HTMLInputElement && !["checkbox", "radio", "file", "date"].includes(x.type));
    const on = (e: FocusEvent) => setTyping(isText(e.target));
    const off = () => setTyping(false);
    document.addEventListener("focusin", on);
    document.addEventListener("focusout", off);
    return () => { document.removeEventListener("focusin", on); document.removeEventListener("focusout", off); };
  }, []);
  const row = "flex min-h-[52px] w-full items-center gap-3 px-4 text-left text-[15px] font-medium";
  const group = "overflow-hidden rounded-2xl bg-[#F7F8FC] shadow-[inset_0_0_0_1px_rgba(15,23,41,0.06)]";
  return (
    <div data-typing={typing ? "" : undefined} className="adm-root-nav lg:hidden print:hidden">
      <nav aria-label="Sections" className="adm-tabbar">
        <div className="adm-tabbar-capsule">
          {tabs.map((x) => (
            <Link key={x.href} href={x.href} aria-current={isActive(x.href, path) ? "page" : undefined} className="adm-tab"><x.icon size={21} strokeWidth={1.8} aria-hidden="true" /><span>{x.short}</span></Link>
          ))}
          <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog" aria-expanded={more} aria-current={!more && !tabs.some((x) => isActive(x.href, path)) ? "page" : undefined} className="adm-tab">
            <Ellipsis size={21} strokeWidth={1.8} aria-hidden="true" /><span>More</span>
          </button>
        </div>
      </nav>
      <Dialog open={more} onClose={() => setMore(false)} label="All sections" width={420}>
        <div className="flex items-center gap-3 pb-3">
          <span className="adm-avatar" aria-hidden="true">{initials(user.name)}</span>
          <div className="min-w-0"><p className="truncate text-[16px] font-semibold text-secondary">{user.name}</p><p className="truncate text-[13px] text-gray-500">@{user.userName} · {user.jobTitle}</p></div>
        </div>
        <div className="mb-3 grid grid-cols-2 gap-2">
          <button type="button" data-variant="secondary" className="adm-btn" onClick={() => then(onSearch)}><Search size={17} aria-hidden="true" />Search</button>
          <button type="button" data-variant="secondary" className="adm-btn" onClick={() => then(onBell)}><Bell size={17} aria-hidden="true" />Notifications{notices > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[12px] text-white">{notices}</span>}</button>
        </div>
        <ul className={group}>
          {other.map((x) => (
            <li key={x.href} className="border-b border-[rgba(15,23,41,0.06)] last:border-0">
              <Link href={x.href} onClick={() => setMore(false)} aria-current={isActive(x.href, path) ? "page" : undefined} className={cx(row, isActive(x.href, path) ? "font-semibold text-primary" : "text-secondary")}>
                <x.icon size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-gray-500" /><span className="min-w-0 flex-1 truncate">{x.name}</span><ChevronRight size={18} className="text-gray-300" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
        <div className={cx(group, "mt-3")}>
          <Link href="/settings" onClick={() => setMore(false)} className={cx(row, "border-b border-[rgba(15,23,41,0.06)] text-secondary")}><Settings size={20} strokeWidth={1.8} aria-hidden="true" className="text-gray-500" /><span className="flex-1">Settings</span><ChevronRight size={18} className="text-gray-300" aria-hidden="true" /></Link>
          <button type="button" onClick={() => { setMore(false); onLogOut(); }} className={cx(row, "text-[#A12E25]")}><LogOut size={20} strokeWidth={1.8} aria-hidden="true" />Log out</button>
        </div>
      </Dialog>
    </div>
  );
}

function LogOutDialog({ open, onClose, name }: { open: boolean; onClose: () => void; name: string }) {
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onClose={onClose} dismissible={!pending} label="Log out" width={380}>
      <DialogHeader icon={<LogOut size={20} strokeWidth={2} />} tone="danger" title="Log out?">Are you sure you want to log out, {name.split(" ")[0]}?</DialogHeader>
      <DialogActions>
        <Button disabled={pending} onClick={onClose}>Cancel</Button>
        <Button variant="danger" busy={pending} onClick={() => start(() => signOut())}>{pending ? "Logging out" : "Log out"}</Button>
      </DialogActions>
    </Dialog>
  );
}
