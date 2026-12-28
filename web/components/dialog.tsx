"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "@/lib/use-dialog";

type Props = { open: boolean; onClose: () => void; label: string; width?: number; dismissible?: boolean; children: ReactNode };

/** A centred panel on computers, a sheet from the bottom on phones. */
export function Dialog({ open, onClose, label, width, dismissible = true, children }: Props) {
  // Stays on the page for the closing animation after "open" turns false.
  const [mounted, setMounted] = useState(open);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setMounted(true);
  }
  const isOpen = useRef(open);
  useEffect(() => {
    isOpen.current = open;
    if (open || !mounted) return;
    // The timer is not stopped: when a saved form leads to another page, this page is hidden first and must still lose its dialog.
    setTimeout(() => { if (!isOpen.current) setMounted(false); }, matchMedia("(min-width: 1024px)").matches ? 170 : 250);
  }, [open, mounted]);
  useEffect(() => {
    if (!open) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = before; };
  }, [open]);
  const dialog = useDialog(open && mounted, () => { if (dismissible) onClose(); }, label);

  if (!mounted || typeof document === "undefined") return null;
  return createPortal(
    <div className="adm adm-scrim" data-closing={open ? undefined : ""} onMouseDown={(e) => { if (e.target === e.currentTarget && dismissible && open) onClose(); }}>
      <div {...dialog} className="adm-dialog" style={width ? ({ "--adm-dialog-w": `${width}px` } as CSSProperties) : undefined}>
        <span className="adm-sheet-handle" aria-hidden="true" />
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function DialogHeader({ icon, tone = "info", title, children }: { icon?: ReactNode; tone?: "info" | "danger"; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="adm-dialog-head">
      {icon && <span className="adm-dialog-icon" data-tone={tone} aria-hidden="true">{icon}</span>}
      <div className="min-w-0">
        <h2 className="adm-dialog-title">{title}</h2>
        {children && <div className="adm-dialog-text">{children}</div>}
      </div>
    </div>
  );
}

export const DialogActions = ({ children }: { children: ReactNode }) => <div className="adm-dialog-actions">{children}</div>;
