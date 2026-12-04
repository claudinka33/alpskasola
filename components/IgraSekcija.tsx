"use client";

import { useState } from "react";
import Link from "next/link";
import { Play, Maximize2, Trophy } from "lucide-react";
import Alpi from "@/components/Alpi";

// Igra ALPI Rogla Challenge na začetni strani.
// Na računalniku se igra naloži šele po kliku (da stran ostane hitra), na telefonu in tablici odpre /igra čez cel zaslon.
export default function IgraSekcija() {
  const [igra, setIgra] = useState(false);

  return (
    <section id="igra" className="relative overflow-hidden bg-brand-navy py-14 text-white lg:py-20">
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:px-8">
        <div>
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
            <Trophy size={14} className="text-brand-orange" /> Nova igra Alpske šole
          </p>
          <h2 className="mb-4 text-3xl font-extrabold leading-[1.1] tracking-tight lg:text-5xl">
            Smučaj z <span className="text-brand-orange">ALPIJEM</span> po Rogli
          </h2>
          <p className="mb-6 max-w-lg text-base opacity-90 lg:text-lg">
            Slalom, veleslalom, super-G, smuk s skoki in freestyle park s salti in drogovi. Smučaj ali bordaj,
            vpiši se na lestvico in premagaj senco najhitrejšega.
          </p>
          <ul className="mb-7 grid max-w-lg gap-2 text-sm opacity-90">
            <li>Carving prinese hiter čas, oddrsavanje te upočasni, tako kot na pravi progi.</li>
            <li>Deluje na računalniku, telefonu in tablici.</li>
          </ul>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/igra"
              className="inline-flex items-center gap-2 rounded-xl bg-brand-orange px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-brand-orange/40 transition-colors hover:bg-brand-orange-dark lg:hidden"
            >
              <Play size={16} /> Igraj zdaj
            </Link>
            <Link
              href="/igra"
              className="hidden items-center gap-2 rounded-xl border border-white/30 px-6 py-3.5 text-sm font-semibold transition-colors hover:bg-white/10 lg:inline-flex"
            >
              <Maximize2 size={16} /> Igraj čez cel zaslon
            </Link>
          </div>
        </div>

        <div className="relative">
          {igra ? (
            <iframe
              src="/igra-alpi/index.html"
              title="Igra ALPI Rogla Challenge"
              className="aspect-[16/10] w-full rounded-2xl border-0 shadow-2xl shadow-black/40"
              allow="fullscreen; autoplay"
            />
          ) : (
            <>
              {/* Telefon in tablica: povezava na /igra */}
              <Link
                href="/igra"
                className="group relative block aspect-[16/10] w-full overflow-hidden rounded-2xl bg-gradient-to-b from-sky-200 via-slate-100 to-white shadow-2xl shadow-black/40 lg:hidden"
                aria-label="Odpri igro ALPI Rogla Challenge"
              >
                <Poster />
              </Link>
              {/* Računalnik: igra se naloži na mestu */}
              <button
                type="button"
                onClick={() => setIgra(true)}
                className="group relative hidden aspect-[16/10] w-full overflow-hidden rounded-2xl bg-gradient-to-b from-sky-200 via-slate-100 to-white shadow-2xl shadow-black/40 lg:block"
                aria-label="Zaženi igro ALPI Rogla Challenge"
              >
                <Poster />
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function Poster() {
  return (
    <>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 800 500" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path d="M0,300 L140,150 L250,240 L380,110 L520,230 L640,140 L800,260 L800,500 L0,500 Z" fill="#cbd5e1" />
        <path d="M380,110 L420,150 L400,160 L360,140 Z M140,150 L170,180 L130,185 Z M640,140 L675,175 L630,178 Z" fill="#fff" />
        <path d="M0,360 C200,300 600,300 800,360 L800,500 L0,500 Z" fill="#f8fafc" />
        <path d="M400,500 C380,440 470,410 430,360 C400,320 450,300 420,270" stroke="#2f6fd6" strokeWidth="6" fill="none" strokeLinecap="round" />
        <g fill="#d7262e"><rect x="455" y="318" width="5" height="44" /><rect x="372" y="282" width="5" height="40" /></g>
      </svg>
      <Alpi poza="smuca" className="absolute bottom-[6%] left-[8%] w-[34%] drop-shadow-xl" />
      <Alpi poza="bord" className="absolute bottom-[4%] right-[4%] w-[36%] drop-shadow-xl" />
      <span className="absolute left-1/2 top-[34%] inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-2xl bg-brand-orange px-6 py-3.5 text-base font-extrabold text-white shadow-xl shadow-brand-orange/40 transition-transform group-hover:scale-105">
        <Play size={20} fill="currentColor" /> Igraj
      </span>
    </>
  );
}
