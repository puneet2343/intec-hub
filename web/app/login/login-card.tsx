"use client";

import Image from "next/image";
import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { motion, MotionConfig, type Variants } from "framer-motion";
import { ArrowRight, Check, ChevronDown, Eye, EyeOff, UsersRound } from "lucide-react";
import { Dialog, DialogActions, DialogHeader } from "@/components/dialog";
import { Button, Notice, Spinner } from "@/components/ui";
import { signIn } from "@/lib/actions";
import { cx } from "@/lib/cx";

// Made-up people, one or more for each role. The password is always firstname@intec.
const demo = [
  ["Founder", "Sees and changes everything", ["Amara"]],
  ["Director", "Sees everything, manages accounts", ["Rohan", "Elise"]],
  ["Operations", "Runs all vacancies and imports", ["Tomas"]],
  ["Consultant", "Works on own vacancies and target", ["Sara", "Imran", "Freya", "Kwame", "Leila"]],
  ["Resourcer", "Finds people and puts them forward", ["Jonas", "Priya"]],
] as const;

const ease: [number, number, number, number] = [0.16, 1, 0.3, 1];
const card: Variants = { hidden: { opacity: 0, scale: 0.965, y: 26 }, visible: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.8, ease, staggerChildren: 0.08 } } };
const left: Variants = { hidden: { opacity: 0, x: -22 }, visible: { opacity: 1, x: 0, transition: { duration: 0.8, ease } } };
const item: Variants = { hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: { duration: 0.52, ease } } };
const label = "adm-field-label lg:mb-2 lg:ml-1 lg:block lg:text-[13px] lg:font-bold lg:uppercase lg:tracking-[0.12em] lg:text-secondary/65";
const input = "adm-input lg:h-[56px] lg:w-full lg:rounded-[18px] lg:border lg:border-gray-200 lg:bg-[#F6F8FB] lg:px-5 lg:text-[14px] lg:font-medium lg:text-secondary lg:shadow-[inset_0_1px_2px_rgba(15,23,42,0.025)] lg:outline-none lg:transition-all lg:placeholder:text-gray-400 lg:hover:border-primary/25 lg:hover:bg-white lg:focus:border-primary/50 lg:focus:bg-white lg:focus:shadow-[0_0_0_4px_rgba(40,63,143,0.08),0_10px_28px_rgba(15,23,41,0.06)] disabled:opacity-60";

export function LoginCard({ children }: { children: ReactNode }) {
  const [state, action, pending] = useActionState(signIn, null);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [problem, setProblem] = useState("");
  const [choosing, setChoosing] = useState(false);
  const submit = useRef<HTMLButtonElement>(null);
  const done = !!state && "done" in state;
  const busy = pending || done;
  const error = problem || (!pending && state && "error" in state ? state.error : "");

  // A full page load, so nothing of the person who was signed in before stays in the browser.
  useEffect(() => { if (done) window.location.replace("/"); }, [done]);
  const chosen = demo.flatMap(([role, , people]) => people.map((x) => ({ role, name: x as string }))).find((x) => x.name.toLowerCase() === name.trim().toLowerCase());

  function send(userName: string, word: string) {
    if (!userName.trim() || !word) return setProblem("Enter your user name and your password.");
    setProblem("");
    const data = new FormData();
    data.set("userName", userName.trim().toLowerCase());
    data.set("password", word);
    startTransition(() => action(data));
  }
  /** Only fills the form. The person signs in with the button. */
  function use(person: string) {
    setName(person.toLowerCase()); setPassword(`${person.toLowerCase()}@intec`); setProblem(""); setChoosing(false);
    setTimeout(() => submit.current?.focus(), 260);
  }

  return (
    <MotionConfig reducedMotion="user">
      <Backdrop />
      <motion.div variants={card} initial="hidden" animate="visible" className="adm-login-card lg:relative lg:z-10 lg:h-[660px] lg:w-full lg:max-w-[980px] lg:overflow-hidden lg:rounded-[46px] lg:border lg:border-white/20 lg:shadow-[0_50px_140px_-30px_rgba(0,0,0,0.52)]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 max-lg:hidden">
          <div className="absolute inset-0 bg-white/10 backdrop-blur-[42px] backdrop-saturate-150" />
          <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.30)_0%,rgba(255,255,255,0.12)_35%,rgba(255,255,255,0.025)_100%)]" />
          <div className="absolute inset-[1px] rounded-[45px] border border-white/[0.12]" />
          <div className="absolute left-[8%] top-0 h-px w-[70%] bg-gradient-to-r from-transparent via-white/80 to-transparent" />
        </div>
        <motion.section variants={left} className="absolute inset-y-0 left-0 z-20 hidden w-[45%] flex-col justify-between overflow-hidden p-12 text-white lg:flex">
          <Image src="/logo-white.svg" alt="Intec Select" width={150} height={55} priority className="relative z-10 self-start" />
          <div className="relative z-10 mb-4 max-w-[330px]">
            <p className="mb-2 text-[17px] font-medium tracking-wide text-white/80">Welcome to</p>
            <p className="bg-gradient-to-b from-white to-white/80 bg-clip-text pb-1 text-[48px] font-bold leading-[1.04] tracking-[-0.05em] text-transparent">Intec<br />Hub</p>
            <span className="mt-7 inline-flex items-center rounded-full border border-white/30 bg-white/[0.12] px-5 py-2 text-[12px] font-bold uppercase tracking-[0.2em] text-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]">Concept project</span>
          </div>
        </motion.section>

        <section className="adm-login-form lg:absolute lg:inset-y-0 lg:right-0 lg:z-30 lg:flex lg:w-[55%] lg:flex-col lg:justify-center lg:rounded-l-[44px] lg:border-l lg:border-white/75 lg:bg-white/[0.95] lg:px-14 lg:shadow-[-18px_0_55px_rgba(0,0,0,0.09)]">
          <div className="mx-auto w-full max-w-[390px]">
            <Image src="/logo.svg" alt="Intec Select" width={136} height={50} priority className="mb-6 lg:hidden" />
            <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.02em] text-secondary">Sign in</h1>
            <p className="mt-1.5 text-[15px] text-gray-500 lg:text-[14px]">First choose who you are. Your name and password are then filled in.</p>
            <div className="mt-4 space-y-3 empty:hidden" aria-live="polite">{error ? <Notice>{error}</Notice> : !busy && children}</div>
            <form noValidate onSubmit={(e) => { e.preventDefault(); if (!busy) send(name, password); }} className="mt-4 space-y-4">
              <motion.div variants={item}>
                <span id="who" className={label}>Who are you</span>
                <button type="button" disabled={busy} aria-haspopup="dialog" aria-labelledby="who chosen" onClick={() => setChoosing(true)} className={cx(input, "flex items-center gap-3 text-left")}>
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary/[0.09] text-[12px] font-bold text-primary" aria-hidden="true">{chosen ? chosen.name[0] : <UsersRound size={16} />}</span>
                  <span id="chosen" className="min-w-0 flex-1 truncate">{chosen ? <><b className="font-semibold text-secondary">{chosen.name}</b>, {chosen.role}</> : "Choose a demo person"}</span><ChevronDown size={18} aria-hidden="true" className="shrink-0 text-gray-400" />
                </button>
              </motion.div>
              <motion.div variants={item}>
                <label htmlFor="userName" className={label}>User name</label>
                <input id="userName" name="userName" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={40} placeholder="Enter your user name" value={name} disabled={busy} aria-invalid={error && !name.trim() ? true : undefined} onChange={(e) => { setName(e.target.value); setProblem(""); }} className={input} />
              </motion.div>
              <motion.div variants={item}>
                <label htmlFor="password" className={label}>Password</label>
                <div className="relative">
                  <input id="password" name="password" type={visible ? "text" : "password"} autoComplete="new-password" maxLength={200} placeholder="Enter your password" value={password} disabled={busy} aria-invalid={error && !password ? true : undefined} onChange={(e) => { setPassword(e.target.value); setProblem(""); }} className={cx(input, "!pr-14")} />
                  <button type="button" disabled={busy} aria-pressed={visible} aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible((x) => !x)} className="absolute right-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl text-gray-500 transition-colors hover:bg-primary/[0.06] hover:text-primary">
                    {visible ? <Eye size={18} strokeWidth={1.9} aria-hidden="true" /> : <EyeOff size={18} strokeWidth={1.9} aria-hidden="true" />}
                  </button>
                </div>
              </motion.div>
              <motion.div variants={item} className="pt-1">
                <button ref={submit} type="submit" disabled={busy} aria-busy={pending || undefined} data-variant="primary" data-size="lg" data-state={done ? "success" : pending ? "loading" : "idle"}
                  className={cx("adm-btn adm-login-submit relative w-full overflow-hidden lg:!h-[56px] lg:!rounded-[18px] lg:!font-bold lg:transition-all lg:duration-300 lg:disabled:!opacity-100", done ? "lg:!bg-[#16835A]" : "lg:!bg-[linear-gradient(135deg,#283F8F_0%,#4361EE_60%,#7E12E3_130%)] lg:shadow-[0_14px_32px_rgba(67,97,238,0.28)] lg:hover:-translate-y-0.5")}>
                  {!busy && <motion.span aria-hidden="true" initial={{ x: "-180%" }} animate={{ x: "430%" }} transition={{ duration: 2.2, repeat: Infinity, repeatDelay: 3, ease: "easeInOut" }} className="pointer-events-none absolute inset-y-0 left-0 w-[30%] -skew-x-12 bg-gradient-to-r from-transparent via-white/20 to-transparent" />}
                  {done ? <><Check size={19} strokeWidth={2.6} aria-hidden="true" />Signed in</> : pending ? <><Spinner className="h-[18px] w-[18px]" />Signing in...</> : <>Sign in<ArrowRight size={19} strokeWidth={2.3} aria-hidden="true" /></>}
                </button>
              </motion.div>
            </form>
          </div>
        </section>
      </motion.div>

      <Dialog open={choosing} onClose={() => setChoosing(false)} label="Who are you?" width={480}>
        <DialogHeader icon={<UsersRound size={20} />} title="Who are you?">Each role sees and may do different things. All people are made up.</DialogHeader>
        <ul className="mt-4 divide-y divide-gray-100">
          {demo.map(([role, text, people]) => (
            <li key={role} className="py-3">
              <p className="text-[14px] font-semibold text-secondary">{role}</p><p className="text-[13px] text-gray-500">{text}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">{people.map((x) => <button key={x} type="button" onClick={() => use(x)} className="inline-flex min-h-9 items-center rounded-full border border-gray-200 bg-white px-3.5 text-[13px] font-semibold text-gray-700 transition-colors hover:border-primary/40 hover:text-primary max-lg:min-h-11">{x}</button>)}</div>
            </li>
          ))}
        </ul>
        <DialogActions><Button onClick={() => setChoosing(false)}>Close</Button></DialogActions>
      </Dialog>
    </MotionConfig>
  );
}

const Backdrop = () => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-0 max-lg:hidden">
    <div className="absolute inset-0 bg-[linear-gradient(135deg,var(--color-primary)_0%,var(--color-secondary-mid)_46%,var(--color-secondary-dark)_100%)]" />
    <div className="absolute inset-0 bg-[radial-gradient(circle_at_10%_5%,rgba(255,255,255,0.28),transparent_28%),radial-gradient(circle_at_90%_88%,rgba(126,18,227,0.34),transparent_34%),radial-gradient(circle_at_55%_45%,rgba(255,255,255,0.08),transparent_34%)]" />
    <motion.div animate={{ x: [0, 46, -18, 0], y: [0, -38, 20, 0], scale: [1, 1.08, 0.96, 1] }} transition={{ duration: 22, repeat: Infinity, ease: "easeInOut" }} className="absolute -left-[18%] -top-[34%] h-[780px] w-[780px] rounded-full bg-white/[0.14] blur-[125px]" />
    <motion.div animate={{ x: [0, -34, 18, 0], y: [0, 30, -24, 0], scale: [1, 0.95, 1.08, 1] }} transition={{ duration: 28, repeat: Infinity, ease: "easeInOut" }} className="absolute -bottom-[38%] -right-[20%] h-[760px] w-[760px] rounded-full bg-[#4361EE]/30 blur-[140px]" />
    <div className="absolute inset-0 opacity-[0.035]" style={{ backgroundImage: "radial-gradient(rgba(255,255,255,0.9) 0.6px, transparent 0.6px)", backgroundSize: "18px 18px" }} />
  </div>
);
