"use client";

import { useRef, useTransition } from "react";
import { Download, FileText, Trash2, Upload } from "lucide-react";
import { ActionButton } from "@/components/form";
import { toast } from "@/components/toast";
import { Button, Panel } from "@/components/ui";
import { dateTime, fileSize } from "@/lib/format";
import type { CandidateDetail } from "@/lib/types";
import { deleteCv, uploadCv } from "@/lib/work";

export function CvPanel({ id, cv, maxMb }: { id: number; cv: CandidateDetail["cv"]; maxMb: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const send = (file?: File) => {
    if (input.current) input.current.value = "";
    if (!file) return;
    if (file.size > maxMb * 1024 * 1024) { toast(`The file is larger than ${maxMb} MB.`, "danger"); return; }
    start(async () => {
      const form = new FormData();
      form.set("file", file);
      try {
        const result = await uploadCv(id, form);
        if (result && "error" in result) toast(result.error, "danger"); else toast("The CV is saved.");
      } catch { toast("The file could not be sent. Please try again.", "danger"); }
    });
  };
  return (
    <Panel title="CV" icon={<FileText size={16} />}>
      {cv ? (
        <div className="mb-3 flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-red-50 text-red-600"><FileText size={18} aria-hidden="true" /></span>
          <div className="min-w-0 flex-1"><a href={`/candidates/${id}/cv`} download className="block truncate text-[14px] font-semibold text-secondary hover:text-primary">{cv.fileName}</a><p className="text-[13px] text-gray-500">{fileSize(cv.size)}, {dateTime(cv.uploadedAtUtc)} by {cv.uploadedBy}</p></div>
          <a href={`/candidates/${id}/cv`} download aria-label="Download the CV" title="Download" className="grid h-8 w-8 place-items-center rounded-md border border-gray-200 text-gray-500 hover:border-primary/30 hover:text-primary"><Download size={15} aria-hidden="true" /></a>
          <ActionButton label="Delete the CV" look="row" danger icon={<Trash2 size={14} aria-hidden="true" />} success="The CV is deleted." action={() => deleteCv(id)} />
        </div>
      ) : <p className="mb-3 text-[14px] leading-5 text-gray-500">No CV yet. PDF or Word, up to {maxMb} MB.</p>}
      <input ref={input} type="file" accept=".pdf,.docx" aria-label="Choose a CV" className="sr-only" tabIndex={-1} onChange={(e) => send(e.target.files?.[0])} />
      <Button busy={pending} icon={<Upload size={15} aria-hidden="true" />} onClick={() => input.current?.click()} className="w-full">{cv ? "Replace the CV" : "Upload a CV"}</Button>
    </Panel>
  );
}
