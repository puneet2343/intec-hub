import type { JobType, Workplace } from "./types";

const pounds = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
const short = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", notation: "compact", maximumSignificantDigits: 3 });

// Names of days and months are written out here. Browsers and servers do not agree on "Sep" or "Sept", or on commas.
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const money = (value: number) => pounds.format(value);
export const shortMoney = (value: number) => (value < 1000 ? pounds.format(value) : short.format(value).replace("K", "k").replace("M", "m"));
export const count = (value: number) => value.toLocaleString("en-GB");
export const date = (value: string) => `${dayMonth(value)} ${value.slice(0, 4)}`;
export const monthName = (value: string) => `${months[Number(value.slice(5, 7)) - 1]} ${value.slice(0, 4)}`;
export const dateTime = (value: string) => `${date(dayOf(value))}, ${time(value)}`;
/** From a day like 2026-12-28. */
const dayMonth = (value: string) => `${Number(value.slice(8, 10))} ${months[Number(value.slice(5, 7)) - 1].slice(0, 3)}`;
export const plural = (value: number, one: string, many = `${one}s`) => `${count(value)} ${value === 1 ? one : many}`;
export const pay = (type: JobType, from: number, to: number) => `${money(from)} to ${money(to)} a ${type === "Contract" ? "day" : "year"}`;
export const shortPay = (type: JobType, from: number, to: number) => `${shortMoney(from)} to ${shortMoney(to)} a ${type === "Contract" ? "day" : "year"}`;
export const workplace = (value: Workplace) => (value === "OnSite" ? "On site" : value);
export const initials = (name: string) => name.split(" ").map((x) => x[0]).slice(0, 2).join("");
export const pounds2 = (value: number) => value.toLocaleString("en-GB", { style: "currency", currency: "GBP" });

// Times are always shown in UK time, wherever the server or the reader is.
const zone = { timeZone: "Europe/London" } as const;
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", ...zone });
const isoDay = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", ...zone });
export const time = (utc: string) => clock.format(new Date(utc));
/** The UK day of a moment, as 2026-12-28. */
export const dayOf = (utc: string | Date) => isoDay.format(new Date(utc));
export const today = () => dayOf(new Date());
export const weekday = (value: string) => `${weekdays[new Date(value).getUTCDay()]} ${Number(value.slice(8, 10))} ${months[Number(value.slice(5, 7)) - 1]}`;
export const shortWeekday = (value: string) => `${weekdays[new Date(value).getUTCDay()].slice(0, 3)} ${dayMonth(value)}`;
export const addDays = (value: string, days: number) => new Date(Date.parse(value) + days * 86_400_000).toISOString().slice(0, 10);
export const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
export const interviewKind = { Phone: "Phone", Video: "Video", InPerson: "In person" } as const;
