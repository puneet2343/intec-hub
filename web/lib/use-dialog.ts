"use client";

import { useEffect, useRef } from "react";

const open: HTMLElement[] = [];
const focusable = 'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Keyboard behaviour of a dialog: focus moves in and stays in, Escape closes, focus goes back where it was. */
export function useDialog(isOpen: boolean, onClose: () => void, label: string) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const dialog = ref.current;
    if (!isOpen || !dialog) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    open.push(dialog);
    const controls = () => Array.from(dialog.querySelectorAll<HTMLElement>(focusable)).filter((x) => !x.matches(':disabled, [tabindex="-1"]') && x.getClientRects().length);
    const first = () => (dialog.querySelector<HTMLElement>("[data-first]") ?? controls()[0] ?? dialog).focus();
    const frame = requestAnimationFrame(first);
    const onKey = (e: KeyboardEvent) => {
      if (open.at(-1) !== dialog) return;
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close.current(); }
      if (e.key !== "Tab") return;
      const items = controls();
      const edge = e.shiftKey ? items[0] : items.at(-1);
      if (!edge || document.activeElement === edge || !dialog.contains(document.activeElement)) {
        e.preventDefault();
        ((e.shiftKey ? items.at(-1) : items[0]) ?? dialog).focus();
      }
    };
    const onFocus = (e: FocusEvent) => { if (open.at(-1) === dialog && !dialog.contains(e.target as Node)) first(); };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("focusin", onFocus);
    return () => {
      cancelAnimationFrame(frame);
      open.splice(open.indexOf(dialog), 1);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("focusin", onFocus);
      if (before?.isConnected) before.focus();
    };
  }, [isOpen]);
  return { ref, role: "dialog" as const, "aria-modal": true as const, "aria-label": label, tabIndex: -1 };
}
