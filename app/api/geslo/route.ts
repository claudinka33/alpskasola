import { NextRequest, NextResponse } from "next/server";
import { sql } from "@vercel/postgres";
import { preberiZeton, porabiZeton, ustvariZeton, zagotoviUciteljskeTabele } from "@/lib/uciteljskiDostop";
import { ustvariToken, nastaviSession } from "@/lib/auth";
import { posljiPovezavoZaGeslo } from "@/lib/email";

export const dynamic = "force-dynamic";

// GET ?z=zeton → komu pripada povezava in ali še velja
export async function GET(req: NextRequest) {
  const z = req.nextUrl.searchParams.get("z") || "";
  const r = z ? await preberiZeton(z) : null;
  if (!r) return NextResponse.json({ veljaven: false });
  return NextResponse.json({ veljaven: r.veljaven, ime: r.ime, email: r.email });
}

// POST { z, geslo }               → nastavi geslo in prijavi
// POST { pozabljeno: true, email } → pošlji povezavo za novo geslo (vedno odgovori enako)
export async function POST(req: NextRequest) {
  try {
    const d = await req.json();
    if (d.pozabljeno) {
      await zagotoviUciteljskeTabele();
      const email = String(d.email || "").trim().toLowerCase();
      const r = await sql<{ id: number; ime: string; email: string }>`SELECT id, ime, email FROM admini WHERE lower(email) = ${email};`;
      if (r.rows[0]) {
        const zeton = await ustvariZeton(r.rows[0].id, 1);
        await posljiPovezavoZaGeslo({
          email: r.rows[0].email,
          ime: r.rows[0].ime,
          povezava: `${req.nextUrl.origin}/nastavi-geslo?z=${zeton}`,
          novo: false,
        });
      }
      return NextResponse.json({ ok: true });
    }
    const geslo = String(d.geslo || "");
    if (geslo.length < 6) return NextResponse.json({ error: "Geslo naj ima vsaj 6 znakov." }, { status: 400 });
    const z = await porabiZeton(String(d.z || ""), geslo);
    const v = await sql<{ vloga: string }>`SELECT vloga FROM admini WHERE id = ${z.admin_id};`;
    await nastaviSession(ustvariToken({ id: z.admin_id, email: z.email, ime: z.ime, vloga: v.rows[0]?.vloga }));
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Napaka" }, { status: 400 });
  }
}
