"use client";

import { useState, useTransition } from "react";
import { Check, Copy, Link2, Unlink } from "lucide-react";
import { ActionButton } from "@/components/form";
import { toast } from "@/components/toast";
import { Button, Panel } from "@/components/ui";
import { dateTime } from "@/lib/format";
import type { ClientDetail } from "@/lib/types";
import { makeLink, stopLink } from "@/lib/work";

/** A private address the client can open without an account. The full address is only known right after it was made. */
export function SharePanel({ id, links, demo }: { id: number; links: ClientDetail["links"]; demo: boolean }) {
  const [days, setDays] = useState(30);
  const [address, setAddress] = useState("");
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const make = () => start(async () => {
    try {
      const result = await makeLink(id, days);
      if ("error" in result) toast(result.error, "danger"); else { setAddress(result.address); setCopied(false); }
    } catch { toast("The link could not be made. Please try again.", "danger"); }
  });
  const copy = async () => { try { await navigator.clipboard.writeText(address); setCopied(true); } catch { toast("Copying is not allowed here. Select the address and copy it by hand.", "danger"); } };
  return (
    <Panel title="Progress link for the client" text="Open vacancies and their progress, without an account" icon={<Link2 size={16} />}>
      <div className="flex gap-2">
        <label className="min-w-0 flex-1"><span className="sr-only">The link works for</span><select value={days} onChange={(e) => setDays(Number(e.target.value))} className="form-select adm-input"><option value={7}>Works for 7 days</option><option value={30}>Works for 30 days</option><option value={90}>Works for 90 days</option></select></label>
        <Button variant="primary" busy={pending} onClick={make} className="!h-11">Make a link</Button>
      </div>
      {demo && <p className="mt-2 text-[13px] leading-5 text-gray-500">In this demo a link only opens in the browser that made it, because your data stays there.</p>}
      {address && (
        <div className="fade-in mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
          <p className="text-[13px] font-semibold text-emerald-800">Copy it now. For safety it is shown only once.</p>
          <div className="mt-2 flex gap-2"><input readOnly aria-label="Link for the client" value={address} onFocus={(e) => e.target.select()} className="form-input adm-input min-w-0 flex-1 !text-[13px]" /><Button onClick={copy} icon={copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} className="!h-11">{copied ? "Copied" : "Copy"}</Button></div>
        </div>
      )}
      {links.length > 0 && (
        <ul className="mt-3 divide-y divide-gray-100 border-t border-gray-100">
          {links.map((x) => (
            <li key={x.id} className="flex items-center gap-3 py-2.5"><div className="min-w-0 flex-1 text-[13px] leading-5"><p className="font-semibold text-secondary">Works until {dateTime(x.expiresAtUtc)}</p><p className="text-gray-500">Made by {x.createdBy}. {x.lastOpenedAtUtc ? `Last opened ${dateTime(x.lastOpenedAtUtc)}.` : "Not opened yet."}</p></div>
              <ActionButton label="Stop this link" look="row" danger icon={<Unlink size={14} aria-hidden="true" />} success="The link does not work any more." action={() => stopLink(x.id)} /></li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
