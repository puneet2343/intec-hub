"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { FileSpreadsheet, UploadCloud } from "lucide-react";
import { headButton, Metric, Notice, Panel, Spinner } from "@/components/ui";
import { checkFile, saveFile, type UploadResult } from "@/lib/actions";
import { cx } from "@/lib/cx";
import { count, plural } from "@/lib/format";
import type { ImportPreview, RowMessage } from "@/lib/types";

const MAX = 4 * 1024 * 1024;

export function Uploader() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [saved, setSaved] = useState<ImportPreview | null>(null);
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const clear = () => { setFile(null); setPreview(null); setError(""); if (input.current) input.current.value = ""; };
  const send = (f: File, work: (form: FormData) => Promise<UploadResult>, done: (p: ImportPreview) => void) =>
    start(async () => {
      const form = new FormData();
      form.set("file", f);
      try {
        const result = await work(form);
        if ("error" in result) { clear(); setError(result.error); } else done(result.preview);
      } catch {
        clear();
        setError("The file could not be sent. Please try again.");
      }
    });

  function choose(f?: File) {
    if (!f) return;
    clear();
    setSaved(null);
    if (f.size > MAX) return setError("The file is larger than 4 MB. Please split it.");
    setFile(f);
    send(f, checkFile, setPreview);
  }

  return (
    <Panel title={preview ? "2. Check and save" : "1. Choose a file"} icon={<FileSpreadsheet size={16} />}>
      {saved && <Notice tone="success" className="mb-4">{plural(saved.valid, "candidate")} saved from {saved.fileName}. <Link href="/candidates" className="font-semibold underline">Show the candidates</Link></Notice>}
      {error && <Notice className="mb-4">{error}</Notice>}
      {!preview && (
        <div onDragOver={() => setOver(true)} onDragLeave={() => setOver(false)} onDrop={() => setOver(false)}
          className={cx("relative grid min-h-[260px] place-items-center rounded-2xl border-2 border-dashed px-4 text-center transition-colors focus-within:border-primary", over ? "border-primary bg-primary/[0.06]" : "border-gray-200 bg-gray-50/70 hover:border-primary/40")}>
          <div aria-live="polite">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/[0.08] text-primary">{pending ? <Spinner className="h-6 w-6" /> : <UploadCloud size={26} strokeWidth={1.8} aria-hidden="true" />}</span>
            <p className="mt-4 text-[16px] font-semibold text-secondary">{pending ? "Checking the file" : "Choose a file or drop it here"}</p>
            <p className="mt-1 text-[14px] text-gray-500">{pending && file ? file.name : "Excel or CSV, at most 4 MB and 5,000 rows"}</p>
          </div>
          <input ref={input} type="file" accept=".csv,.xlsx" aria-label="Choose a file" disabled={pending} onChange={(e) => choose(e.target.files?.[0])} className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-wait" />
        </div>
      )}
      {preview && file && (
        <>
          <p className="truncate text-[14px] text-gray-500">File: <b className="font-semibold text-secondary">{preview.fileName}</b></p>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
            <Metric title="Ready" value={count(preview.valid)} accent /><Metric title="Refused" value={count(preview.rejectedCount)} /><Metric title="To check" value={count(preview.warningCount)} />
          </div>
          {preview.valid === 0 && <Notice className="mt-4">No row can be saved. Correct the file and choose it again.</Notice>}
          <Messages title="Refused rows" rows={preview.rejected} total={preview.rejectedCount} />
          <Messages title="Saved, but please check" rows={preview.warnings} total={preview.warningCount} />
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" disabled={pending || preview.valid === 0} onClick={() => send(file, saveFile, (p) => { clear(); setSaved(p); })} className={cx(headButton(true), "max-lg:h-12 max-lg:flex-1 max-lg:rounded-full")}>{pending && <Spinner />}{pending ? "Saving" : `Save ${plural(preview.valid, "candidate")}`}</button>
            <button type="button" disabled={pending} onClick={clear} className={cx(headButton(), "max-lg:h-12 max-lg:flex-1 max-lg:rounded-full")}>Choose another file</button>
          </div>
        </>
      )}
    </Panel>
  );
}

const Messages = ({ title, rows, total }: { title: string; rows: RowMessage[]; total: number }) =>
  rows.length === 0 ? null : (
    <div className="mt-5">
      <h3 className="text-[14px] font-semibold text-secondary">{title}{total > rows.length && <span className="font-normal text-gray-500"> (first {rows.length} of {count(total)})</span>}</h3>
      <div className="mt-2 max-h-[300px] overflow-auto rounded-xl border border-gray-200">
        <table className="data-table min-w-[560px]">
          <thead><tr><th>Row</th><th>Reason</th><th>Name</th><th>Email</th></tr></thead>
          <tbody>{rows.map((x, i) => <tr key={i}><td className="tabular-nums">{x.row}</td><td>{x.reason}</td><td>{x.name}</td><td>{x.email}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
