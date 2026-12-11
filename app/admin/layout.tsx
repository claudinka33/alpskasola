import { pridobiAdminaSPravicami } from "@/lib/auth";
import { imaPravico, smeNaPot, jeAdmin, jeUcitelj, lahkoVidiEkipo, UCITELJ_DOMOV } from "@/lib/pravice";
import { redirect } from "next/navigation";
import UciteljLupina from "./UciteljLupina";
import { headers } from "next/headers";
import Link from "next/link";
import { type Skupina } from "./Meni";
import Lupina from "./Lupina";
import { Inter } from "next/font/google";

const inter = Inter({ subsets: ["latin", "latin-ext"], display: "swap", variable: "--font-admin" });

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await pridobiAdminaSPravicami();
  const pot = headers().get("x-pot") || "/admin";
  const sme = smeNaPot(admin, pot);
  const vidi = (k: string) => imaPravico(admin, k);

  if (!admin) {
    return <div data-admin className="min-h-screen bg-slate-50">{children}</div>;
  }

  // Učitelj vidi samo svoje skupine — vse ostalo ga preusmeri tja
  if (jeUcitelj(admin)) {
    if (!sme) redirect(UCITELJ_DOMOV);
    return (
      <div className={inter.variable}>
        <UciteljLupina ime={admin.ime} ekipa={lahkoVidiEkipo(admin)}>{children}</UciteljLupina>
      </div>
    );
  }

  // Prijavnica = en modul z zavihki (programi, polja, termini, rojstni dan, potrditveni e-mail).
  // V meniju je ena postavka; vodi na prvi zavihek, ki ga uporabnik sme videti.
  const prijavnicaZavihki = [
    { kljuc: "prijavnica", href: "/admin/prijavnica" },
    { kljuc: "termini", href: "/admin/termini" },
    { kljuc: "rojstni-dan", href: "/admin/rojstni-dan" },
    { kljuc: "email", href: "/admin/email" },
  ].filter((z) => vidi(z.kljuc));

  const skupine: Skupina[] = [
    { label: null, postavke: [{ kljuc: "pregled", href: "/admin", label: "Pregled" }] },
    {
      label: "Prijave",
      postavke: [
        // Kartica tečajnika (master–detail) z izvozom PDF/Excel — vidi jo, kdor vidi oddane prijave
        // En meni za prijave: zavihka »Po programih« (Tečajniki) in »Tabela prijav«
        { kljuc: "prijave", href: "/admin/tecajniki", label: "Tečajniki", tudi: ["/admin/izvoz", "/admin/prijave"] },
      ].filter((p) => vidi(p.kljuc)),
    },
    {
      label: "Vodenje skupin",
      postavke: [
        // Prisotnost = en modul z zavihki: hitri vnos (telefon), vadbe, skupine, treningi ekipe
        { kljuc: "prisotnost", href: "/admin/prisotnost", label: "Prisotnost", tudi: ["/admin/vadba", "/admin/ekipa"] },
        { kljuc: "placila", href: "/admin/placila", label: "Plačila" },
        { kljuc: "ure", href: "/admin/ure", label: "Ure učiteljev" },
      ].filter((p) => vidi(p.kljuc)),
    },
    // Treningi ekipe so zavihek v Prisotnosti; samostojna postavka samo za tiste brez prisotnosti
    ...(!vidi("prisotnost") && vidi("ekipa")
      ? [{ label: "Tekmovalna ekipa", postavke: [{ kljuc: "ekipa", href: "/admin/ekipa", label: "Treningi ekipe" }] }]
      : []),
    {
      label: "Obveščanje",
      postavke: [
        { kljuc: "kontakti", href: "/admin/kontakti", label: "Kontakti (baza)" },
        { kljuc: "kampanje", href: "/admin/kampanje", label: "Emailing" },
        { kljuc: "datoteke", href: "/admin/datoteke", label: "Datoteke" },
      ].filter((p) => vidi(p.kljuc)),
    },
    {
      label: "Spletna stran",
      postavke: [
        ...(prijavnicaZavihki.length
          ? [{
              kljuc: "prijavnica",
              href: prijavnicaZavihki[0].href,
              label: "Prijavnica in termini",
              tudi: ["/admin/prijavnica", "/admin/termini", "/admin/rojstni-dan", "/admin/email"],
            }]
          : []),
        ...[
          { kljuc: "cenik", href: "/admin/cenik", label: "Cenik" },
          { kljuc: "galerija", href: "/admin/galerija", label: "Galerija in videi" },
          { kljuc: "statistika", href: "/admin/statistika", label: "Statistika" },
        ].filter((p) => vidi(p.kljuc)),
      ],
    },
    {
      label: "Nastavitve",
      postavke: [
        { kljuc: "programi", href: "/admin/programi", label: "Programi" },
        { kljuc: "admini", href: "/admin/admini", label: "Uporabniki" },
      ].filter((p) => vidi(p.kljuc)),
    },
  ];

  return (
    <div className={inter.variable}>
      <Lupina skupine={skupine} ime={admin.ime} vloga={admin.vloga}>
        {sme ? (
          children
        ) : (
          <div className="max-w-lg mx-auto mt-16 bg-white rounded-2xl border border-slate-200/70 p-8 text-center">
            <h1 className="text-xl font-extrabold text-brand-navy mb-2">Nimaš dostopa</h1>
            <p className="text-sm text-slate-600 mb-5">
              Ta razdelek ti ni dodeljen. Če ga potrebuješ za svoje delo, se obrni na skrbnika.
            </p>
            <Link
              href="/admin"
              className="inline-block bg-brand-orange text-white px-5 py-2.5 rounded-lg text-sm font-bold"
            >
              Nazaj na pregled
            </Link>
          </div>
        )}
      </Lupina>
    </div>
  );
}
