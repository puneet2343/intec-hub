"use client";

import { Printer } from "lucide-react";
import { headButton } from "./ui";

export const PrintButton = ({ phone }: { phone?: boolean }) => <button type="button" aria-label="Print or save as PDF" title="Print or save as PDF" onClick={() => window.print()} className={phone ? "adm-icon-btn" : headButton()}><Printer size={phone ? 18 : 15} aria-hidden="true" />{!phone && "Print or PDF"}</button>;
