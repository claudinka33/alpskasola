import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = {
  title: "Igra ALPI Rogla Challenge | Alpska šola Rogla",
  description:
    "Smučaj ali bordaj z ALPIJEM po progah na Rogli: slalom, veleslalom, super-G, smuk in freestyle park. Vpiši se na lestvico in premagaj senco najhitrejšega.",
};

export default function IgraStran() {
  return (
    <main className="flex h-[100dvh] flex-col bg-brand-navy">
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 px-3 text-white sm:px-5">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-semibold opacity-90 hover:opacity-100">
          <ArrowLeft size={16} /> <span className="hidden sm:inline">Alpska šola Rogla</span><span className="sm:hidden">Nazaj</span>
        </Link>
        <span className="truncate text-sm font-extrabold">ALPI Rogla Challenge</span>
        <Link
          href="/prijava"
          className="rounded-lg bg-brand-orange px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-orange-dark"
        >
          Prijava
        </Link>
      </div>
      <iframe
        src="/igra-alpi/index.html"
        title="Igra ALPI Rogla Challenge"
        className="w-full flex-1 border-0"
        allow="fullscreen; autoplay"
      />
    </main>
  );
}
