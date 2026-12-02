"use client";

// Zavihki modula Prisotnost: hitri vnos (telefon), vadbe po skupinah, skupine in ekipe, treningi ekipe
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Smartphone, CalendarCheck, Users, Mountain } from "lucide-react";

let predpomnjeno: { prisotnost: boolean; ekipa: boolean; vloga: string } | null = null;

export default function PrisotnostZavihki() {
  const pot = usePathname() || "";
  const [jaz, setJaz] = useState(predpomnjeno);
  useEffect(() => {
    if (predpomnjeno) return;
    fetch("/api/jaz")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) return;
        predpomnjeno = d;
        setJaz(d);
      })
      .catch(() => {});
  }, []);
  // Učitelji imajo svojo preprosto lupino brez teh zavihkov
  if (jaz?.vloga === "ucitelj") return null;

  const zavihki = [
    ...(jaz?.prisotnost !== false
      ? [
          { href: "/admin/vadba", label: "Hitri vnos", ikona: Smartphone },
          { href: "/admin/prisotnost", label: "Vadbe in %", ikona: CalendarCheck },
          { href: "/admin/prisotnost/skupine", label: "Skupine in učitelji", ikona: Users },
        ]
      : []),
    ...(jaz?.ekipa ? [{ href: "/admin/ekipa", label: "Treningi ekipe", ikona: Mountain }] : []),
  ];
  return (
    <div className="-mx-2 mb-3 overflow-x-auto border-b border-[#DDE3EA] px-2 sm:mx-0 sm:px-0 print:hidden">
      <div className="flex gap-1">
        {zavihki.map(({ href, label, ikona: Ikona }) => {
          const aktiven = pot === href;
          return (
            <Link
              key={href}
              href={href}
              className={`-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-[13px] font-semibold ${
                aktiven ? "border-brand-orange text-brand-navy" : "border-transparent text-[#5B6B7B] hover:text-brand-navy"
              }`}
            >
              <Ikona size={14} /> {label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
