"use client";

import { Bell, Search } from "lucide-react";
import { openFrame } from "./shell";

/** Search and notifications on the phone, where the sidebar is not there. */
export const FrameButtons = () => (
  <>
    <button type="button" aria-label="Search everything" title="Search" onClick={() => openFrame("search")} className="adm-icon-btn"><Search size={18} aria-hidden="true" /></button>
    <button type="button" aria-label="Notifications" title="Notifications" onClick={() => openFrame("notices")} className="adm-icon-btn"><Bell size={18} aria-hidden="true" /></button>
  </>
);
