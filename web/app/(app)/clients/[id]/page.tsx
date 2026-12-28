import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BriefcaseBusiness, Building2, ChevronRight, Globe, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { FormDialog, TextField } from "@/components/form";
import { AddTask, Notes } from "@/components/notes";
import { Refresh } from "@/components/refresh";
import { Avatar, Empty, Fact, Field, Panel, Screen, VacancyBadge } from "@/components/ui";
import { ApiError, get, getMe, getOptions, whole } from "@/lib/api";
import { count, date, money, plural } from "@/lib/format";
import { DEMO } from "@/lib/demo";
import type { ClientDetail } from "@/lib/types";
import { addContact, removeContact } from "@/lib/work";
import { ClientForm } from "../client-form";
import { SharePanel } from "./share-panel";

export const metadata: Metadata = { title: "Client" };

export default async function Page({ params }: PageProps<"/clients/[id]">) {
  const id = whole((await params).id);
  if (!id) notFound();
  const [c, me, options] = await Promise.all([load(id), getMe(), getOptions()]);
  const manager = me.role === "Director" || me.role === "Operations";
  const edit = (phone: boolean) => c.canEdit && <ClientForm options={options} manager={manager} client={c} phone={phone} />;
  return (
    <Screen title={c.name} meta={c.industry} back={{ href: "/clients", label: "Back to clients" }} phoneActions={edit(true)}
      head={
        <>
          <Link href="/clients" className="inline-flex items-center gap-1.5 text-[14px] font-medium text-gray-500 transition-colors hover:text-primary"><ArrowLeft size={15} aria-hidden="true" />Back to clients</Link>
          <div className="mt-3 flex items-start justify-between gap-4">
            <div className="min-w-0"><h1 className="font-heading text-[24px] font-bold tracking-[-0.03em] text-secondary">{c.name}</h1><p className="mt-1 text-[14px] text-gray-500">{c.industry}{c.location && ` • ${c.location}`} • looked after by {c.owner}</p></div>
            <div className="flex shrink-0 items-center gap-2"><Refresh /><AddTask on="Client" id={c.id} name={c.name} team={options.team} me={me.id} />{edit(false)}</div>
          </div>
        </>
      }>
      <div className="mt-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm max-lg:mt-0">
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-primary text-white shadow-sm max-lg:hidden" aria-hidden="true"><Building2 size={24} strokeWidth={1.8} /></span>
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-2.5 lg:grid-cols-4">
            <Fact label="Open vacancies" value={`${count(c.open)} of ${count(c.total)}`} /><Fact label="Placements" value={count(c.placements)} /><Fact label="Fees, all time" value={money(c.fees)} /><Fact label="Not paid yet" value={money(c.unpaid)} />
          </div>
        </div>
        <div className="mt-3 lg:hidden"><AddTask on="Client" id={c.id} name={c.name} team={options.team} me={me.id} look="small" /></div>
      </div>
      <div className="mt-4 grid items-start gap-3 lg:gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.75fr)]">
        <div className="min-w-0 space-y-3 lg:space-y-4">
          <Panel title="Vacancies" icon={<BriefcaseBusiness size={16} />} bodyClassName="" action={<Link href={`/vacancies?status=all&q=${encodeURIComponent(c.name)}`} className="inline-flex min-h-9 items-center gap-1 text-[13px] font-semibold text-primary hover:underline">All {count(c.total)}<ChevronRight size={13} aria-hidden="true" /></Link>}>
            {c.vacancies.length === 0 ? <Empty icon={<BriefcaseBusiness size={20} />} title="No vacancies yet" action={me.role !== "Resourcer" && <Link href="/vacancies/new" className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline"><Plus size={15} aria-hidden="true" />New vacancy</Link>}>The first job of this client appears here.</Empty> : (
              <ul className="divide-y divide-gray-100">
                {c.vacancies.map((x) => (
                  <li key={x.id}><Link href={`/vacancies/${x.id}`} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-primary/[0.03] sm:px-5">
                    <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold text-secondary">{x.title}</span><span className="block truncate text-[13px] text-gray-500">{x.reference} · {x.type} · opened {date(x.openedOn)} · {plural(x.candidates, "candidate")}</span></span>
                    <VacancyBadge value={x.status} /><ChevronRight size={16} className="shrink-0 text-gray-300 group-hover:text-primary" aria-hidden="true" />
                  </Link></li>
                ))}
              </ul>
            )}
          </Panel>
          <Notes on="Client" id={c.id} />
        </div>
        <div className="min-w-0 space-y-3 lg:space-y-4">
          <Panel title="Contacts" icon={<Users size={16} />} bodyClassName="" action={c.canEdit && (
            <FormDialog trigger={{ label: "Add", name: "Add a contact", look: "small", icon: <UserPlus size={14} aria-hidden="true" /> }} icon={<UserPlus size={20} />} title="New contact" text={c.name} submit="Save contact" success="The contact is saved." action={addContact.bind(null, c.id)}>
              <TextField data-first="" label="Name" name="name" required minLength={2} maxLength={80} /><TextField label="Job title" name="jobTitle" required minLength={2} maxLength={80} />
              <TextField label="Email" name="email" type="email" required maxLength={160} /><TextField label="Phone" name="phone" type="tel" maxLength={30} />
            </FormDialog>
          )}>
            {c.contacts.length === 0 ? <Empty icon={<Users size={20} />} title="No contacts yet">Add the person who decides about hiring.</Empty> : (
              <ul className="divide-y divide-gray-100">
                {c.contacts.map((x) => (
                  <li key={x.id} className="flex items-start gap-3 px-4 py-3 sm:px-5"><Avatar name={x.name} />
                    <div className="min-w-0 flex-1 text-[13px] leading-5"><p className="truncate text-[14px] font-semibold text-secondary">{x.name}</p><p className="truncate text-gray-500">{x.jobTitle}</p><a href={`mailto:${x.email}`} className="block truncate text-primary hover:underline">{x.email}</a>{x.phone && <a href={`tel:${x.phone.replaceAll(" ", "")}`} className="text-primary hover:underline">{x.phone}</a>}</div>
                    {c.canEdit && <FormDialog trigger={{ label: `Remove ${x.name}`, look: "row", danger: true, icon: <Trash2 size={14} aria-hidden="true" /> }} tone="danger" icon={<Trash2 size={20} />} title={`Remove ${x.name}?`} text={`${x.name} is no longer shown as a contact at ${c.name}.`} submit="Remove" success="The contact is removed." action={removeContact.bind(null, x.id)} />}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {c.canEdit && <SharePanel id={c.id} links={c.links} demo={DEMO} />}
          <Panel title="Details" icon={<Building2 size={16} />}>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4"><Field label="Consultant">{c.owner}</Field><Field label="Pays within">{plural(c.paymentDays, "day")}</Field><Field label="Location">{c.location ?? "Not known"}</Field>
              <Field label="Website">{c.website ? <a href={c.website} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-primary hover:underline"><Globe size={13} aria-hidden="true" />Open</a> : "Not known"}</Field></div>
          </Panel>
        </div>
      </div>
    </Screen>
  );
}

async function load(id: number) {
  try {
    return await get<ClientDetail>(`/clients/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}
