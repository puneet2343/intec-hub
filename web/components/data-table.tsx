import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import type { Page } from "@/lib/types";
import { Empty, Pager, Showing } from "./ui";

export type Column<T> = { name: string; cell: (x: T) => ReactNode; right?: boolean; /** Hidden on small laptops. */ wide?: boolean };

/** One page of a list: a table on computers, lines on phones. */
export function DataTable<T extends { id: number }>({ title, data, columns, line, href, empty, className }: {
  title: string; data: Page<T>; columns: Column<T>[]; line: (x: T) => ReactNode; href: (page: number) => string; empty: { title: string; text: string; icon?: ReactNode; action?: ReactNode }; className?: string;
}) {
  const look = (c: Column<T>) => cx(c.right && "!text-right", c.wide && "max-[1439px]:hidden");
  return (
    <section className={cx("results mt-5 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm max-lg:mt-3", className)}>
      <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-5 py-3.5 max-lg:hidden"><h2 className="text-[15px] font-semibold text-secondary">{title}</h2>{data.total > 0 && <Showing page={data.pageNumber} size={data.pageSize} total={data.total} />}</div>
      {data.items.length === 0 ? <Empty title={empty.title} icon={empty.icon} action={empty.action}>{empty.text}</Empty> : (
        <>
          <div className="overflow-x-auto max-lg:hidden">
            <table className="data-table tight">
              <thead><tr>{columns.map((c) => <th key={c.name} className={look(c)}>{c.name}</th>)}</tr></thead>
              <tbody>{data.items.map((x) => <tr key={x.id}>{columns.map((c) => <td key={c.name} className={look(c)}>{c.cell(x)}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <ul className="divide-y divide-gray-100 lg:hidden">{data.items.map((x) => <li key={x.id}>{line(x)}</li>)}</ul>
          <Pager page={data.pageNumber} size={data.pageSize} total={data.total} href={href} />
        </>
      )}
    </section>
  );
}
export const Two = ({ top, bottom, max = 230 }: { top: ReactNode; bottom: ReactNode; max?: number }) => <div className="min-w-0" style={{ maxWidth: max }}><div className="truncate text-[14px] font-semibold text-secondary">{top}</div><p className="mt-0.5 truncate !text-[13px] !text-gray-500">{bottom}</p></div>;
