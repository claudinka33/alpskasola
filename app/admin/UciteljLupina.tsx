"use client";

// Preprosta lupina za učitelje: brez menijev administracije, samo njihove skupine.
// Na telefonu deluje kot aplikacija (dodaj na domači zaslon).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";

export default function UciteljLupina({ ime, ekipa, children }: { ime: string; ekipa: boolean; children: React.ReactNode }) {
  const pot = usePathname() || "";
  const zavihki = [
    { href: "/admin/vadba", label: "Moje skupine" },
    ...(ekipa ? [{ href: "/admin/ekipa", label: "Treningi ekipe" }] : []),
  ];
  return (
    <div data-admin className="erp min-h-screen bg-[#EEF1F5] text-[#1B2733]">
      <header className="sticky top-0 z-40 bg-brand-navy text-white pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-12 max-w-2xl items-center gap-2 px-3">
          <img src="/alpska-logo-t.png" alt="Alpska šola" className="h-7 w-auto" />
          <span className="ml-auto max-w-[140px] truncate text-[12px] text-[#D5DFEA]">{ime}</span>
          <form action="/api/admin/logout" method="POST">
            <button type="submit" aria-label="Odjava" title="Odjava" className="grid h-9 w-9 place-items-center rounded hover:bg-white/10">
              <LogOut size={16} />
            </button>
          </form>
        </div>
        {zavihki.length > 1 && (
          <nav className="mx-auto flex max-w-2xl gap-1 px-2">
            {zavihki.map((z) => {
              const aktiven = pot === z.href || pot.startsWith(z.href + "/");
              return (
                <Link key={z.href} href={z.href} className={`border-b-2 px-3 py-2 text-[13px] font-semibold ${aktiven ? "border-brand-orange text-white" : "border-transparent text-[#AFC0D3]"}`}>
                  {z.label}
                </Link>
              );
            })}
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-2xl px-3 pb-28 pt-3">{children}</main>
    </div>
  );
}
