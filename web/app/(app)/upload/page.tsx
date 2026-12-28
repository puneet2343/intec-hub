import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Download, FileSpreadsheet, History, ListChecks } from "lucide-react";
import { Badge, BarLink, Empty, headButton, Panel, Screen } from "@/components/ui";
import { get, getMe, getOptions } from "@/lib/api";
import { count, dateTime } from "@/lib/format";
import type { ImportRow } from "@/lib/types";
import { Uploader } from "./uploader";

export const metadata: Metadata = { title: "Import Candidates" };

export default async function Page() {
  const me = await getMe();
  if (me.role === "Consultant") notFound();
  const [history, options] = await Promise.all([get<ImportRow[]>("/imports"), getOptions()]);
  return (
    <Screen title="Import Candidates" text="Every row is checked first. Nothing is saved before you say so." back={{ href: "/candidates", label: "Back to candidates" }}
      actions={<a href="/candidates-template.csv" download className={headButton()}><Download size={15} aria-hidden="true" />Template</a>} phoneActions={<BarLink href="/candidates-template.csv" download label="Template" icon={<Download size={18} />} />}>
      <div className="mt-5 grid items-start gap-3 max-lg:mt-0 lg:gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.75fr)]">
        <Uploader />
        <div className="space-y-3 lg:space-y-4">
          <Panel title="What the file needs" icon={<ListChecks size={16} />}>
            <p className="text-[14px] leading-6 text-gray-600">One row for each person, with these columns: <b className="font-semibold text-secondary">FirstName, LastName, Email, JobTitle, Area, Location</b>.</p>
            <p className="mt-3 text-[13px] font-medium text-gray-500">Area is one of these</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">{options.areas.map((x) => <li key={x} className="rounded-md bg-gray-100 px-2 py-1 text-[13px] font-medium text-gray-700">{x}</li>)}</ul>
          </Panel>
          <Panel title="Earlier imports" icon={<History size={16} />} bodyClassName="">
            {history.length === 0 ? <Empty icon={<FileSpreadsheet size={20} />} title="No imports yet">Saved files appear here.</Empty> : (
              <ul className="divide-y divide-gray-100">
                {history.map((x) => (
                  <li key={x.id} className="px-4 py-3 sm:px-5"><p className="truncate text-[14px] font-semibold text-secondary" title={x.fileName}>{x.fileName}</p><p className="text-[13px] text-gray-500">{x.uploadedBy} · {dateTime(x.uploadedAtUtc)}</p>
                    <p className="mt-1.5 flex gap-1.5"><Badge tone="success">{count(x.rowsSaved)} saved</Badge>{x.rowsRejected > 0 && <Badge tone="danger">{count(x.rowsRejected)} refused</Badge>}</p></li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </Screen>
  );
}
