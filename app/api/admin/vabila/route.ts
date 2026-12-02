import { NextRequest, NextResponse } from "next/server";
import { sql } from "@vercel/postgres";
import { pridobiAdminaSPravicami } from "@/lib/auth";
import { jeAdmin } from "@/lib/pravice";
import { ustvariUcitelja, ustvariZeton, zagotoviUciteljskeTabele } from "@/lib/uciteljskiDostop";
import { posljiPovezavoZaGeslo } from "@/lib/email";

export const dynamic = "force-dynamic";

// POST { ime, email }        → nov učitelj + e-mail z povezavo za nastavitev gesla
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
    if (d.ponovno) {
      const r = await sql<{ id: number; ime: string; email: string }>`SELECT id, ime, email FROM admini WHERE id = ${Number(d.id)};`;
      if (!r.rows[0]) return NextResponse.json({ error: "Uporabnik ne obstaja." }, { status: 404 });
      ({ id, ime, email } = r.rows[0]);
      novo = true;
    } else {
      ime = String(d.ime || "").trim();
      email = String(d.email || "").trim().toLowerCase();
      if (!ime || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json({ error: "Vpiši ime in pravilen e-naslov." }, { status: 400 });
      }
      id = await ustvariUcitelja(ime, email);
    }
    const zeton = await ustvariZeton(id);
    const povezava = `${req.nextUrl.origin}/nastavi-geslo?z=${zeton}`;
    await posljiPovezavoZaGeslo({ email, ime, povezava, novo });
    return NextResponse.json({ ok: true, povezava, email });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Napaka" }, { status: 400 });
  }
}
