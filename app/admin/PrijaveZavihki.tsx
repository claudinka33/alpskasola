"use client";

// Zavihka nad Tečajniki in tabelo prijav — en meni, dva pogleda na iste prijave
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutList, Table2 } from "lucide-react";

const ZAVIHKI = [
  { href: "/admin/tecajniki", label: "Po programih", ikona: LayoutList },
  { href: "/admin/prijave", label: "Tabela prijav", ikona: Table2 },
];

export default function PrijaveZavihki() {
  const pot = usePathname() || "";
  return (
    <div className="mb-3 flex gap-1 border-b border-[#DDE3EA] print:hidden">
      {ZAVIHKI.map(({ href, label, ikona: Ikona }) => {
        const aktiven = pot === href;
        return (
          <Link
            key={href}
            href={href}
            className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-[13px] font-semibold ${
              aktiven ? "border-brand-orange text-brand-navy" : "border-transparent text-[#5B6B7B] hover:text-brand-navy"
            }`}
          >
            <Ikona size={14} /> {label}
          </Link>
        );
      })}
    </div>
  );
}
