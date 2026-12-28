import type { Metadata } from "next";
import localFont from "next/font/local";
import { after } from "next/server";
import { Suspense } from "react";
import { Notice } from "@/components/ui";
import { DEMO, wakeUp } from "@/lib/demo";
import { LoginCard } from "./login-card";

const sora = localFont({ src: "../fonts/Sora-Regular.ttf", display: "swap" });
export const metadata: Metadata = { title: "Sign in" };

export default function Page({ searchParams }: PageProps<"/login">) {
  return (
    <main className={`adm adm-login adm-classic relative flex min-h-dvh w-full flex-col items-center justify-center overflow-hidden lg:bg-secondary lg:px-6 lg:py-8 ${sora.className}`}>
      <LoginCard><Suspense><Ended searchParams={searchParams} /></Suspense></LoginCard>
      <p className="relative z-10 mt-5 px-4 text-center text-[13px] leading-5 text-gray-500 lg:text-white/80">Concept project by Puneet Shukla, not an official Intec Select site. All people and numbers are made up.</p>
    </main>
  );
}

async function Ended({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { ended, fresh, restored } = await searchParams;
  if (DEMO) after(wakeUp);
  const text = ended ? "Your session has ended. Please sign in again." : fresh ? "The demo starts with fresh data. Please sign in." : restored ? "Your demo data is back. Please sign in once more." : null;
  return text && <Notice tone="info">{text}</Notice>;
}
