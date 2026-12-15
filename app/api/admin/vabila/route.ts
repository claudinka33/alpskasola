import { NextRequest, NextResponse } from "next/server";
import { sql } from "@vercel/postgres";
import { pridobiAdminaSPravicami } from "@/lib/auth";
import { jeAdmin } from "@/lib/pravice";
import { ustvariUcitelja, ustvariZeton, zagotoviUciteljskeTabele, nastaviSkupineOsebe } from "@/lib/uciteljskiDostop";
import { posljiPovezavoZaGeslo } from "@/lib/email";
import { RAZDELKI } from "@/lib/pravice";

export const dynamic = "force-dynamic";

// POST { ime, email, vloga, pravice } → nova oseba + e-mail z povezavo za nastavitev gesla
//   vloga: "ucitelj" (samo svoje skupine) | "zaposleni" (izbrani razdelki) | "admin" (vse)
// POST { id, ponovno: true } → ponovno pošlji povezavo obstoječemu uporabniku
// Vrne tudi povezavo, da jo Zoja lahko pošlje še po SMS/WhatsAppu.
export async function POST(req: NextRequest) {
  const a = await pridobiAdminaSPravicami();
  if (!jeAdmin(a)) return NextResponse.json({ error: "Učitelje dodaja samo admin." }, { status: 403 });
  try {
    await zagotoviUciteljskeTabele();
    const d = await req.json();
    let id: number;
    let ime: string;
    let email: string;
    let novo = true;
    let vloga = "ucitelj";
    if (d.ponovno) {
      const r = await sql<{ id: number; ime: string; email: string }>`SELECT id, ime, email FROM admini WHERE id = ${Number(d.id)};`;
      if (!r.rows[0]) return NextResponse.json({ error: "Uporabnik ne obstaja." }, { status: 404 });
      ({ id, ime, email } = r.rows[0]);
      const v = await sql<{ vloga: string }>`SELECT vloga FROM admini WHERE id = ${id};`;
      vloga = v.rows[0]?.vloga || "zaposleni";
    } else {
      ime = String(d.ime || "").trim();
      email = String(d.email || "").trim().toLowerCase();
      if (!ime || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json({ error: "Vpiši ime in pravilen e-naslov." }, { status: 400 });
      }
      vloga = ["ucitelj", "zaposleni", "admin"].includes(d.vloga) ? d.vloga : "ucitelj";
      const veljavni = RAZDELKI.map((r) => r.kljuc);
      const pravice: string[] =
        vloga === "ucitelj" ? ["prisotnost"] : (Array.isArray(d.pravice) ? d.pravice : []).filter((k: string) => veljavni.includes(k));
      if (vloga === "zaposleni" && pravice.length === 0) {
        return NextResponse.json({ error: "Označi vsaj en razdelek, ki ga oseba vidi." }, { status: 400 });
      }
      id = await ustvariUcitelja(ime, email, vloga, pravice);
      // Katere skupine vidi (učitelj vedno samo izbrane)
      if (vloga === "ucitelj" || pravice.includes("prisotnost")) {
        await nastaviSkupineOsebe(id, vloga !== "ucitelj" && d.vse_skupine !== false, Array.isArray(d.termin_ids) ? d.termin_ids : []);
      }
    }
    const zeton = await ustvariZeton(id);
    const povezava = `${req.nextUrl.origin}/nastavi-geslo?z=${zeton}`;
    await posljiPovezavoZaGeslo({ email, ime, povezava, novo, ucitelj: vloga === "ucitelj" });
    return NextResponse.json({ ok: true, povezava, email });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Napaka" }, { status: 400 });
  }
}
