import { NextRequest, NextResponse } from "next/server";
import { sql } from "@vercel/postgres";
import { pridobiTrenutniAdmin } from "@/lib/auth";
import { zagotoviModule } from "@/lib/moduli";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const admin = await pridobiTrenutniAdmin();
  if (!admin) return NextResponse.json({ error: "Nedovoljeno" }, { status: 401 });

  const id = Number(params.id);
  if (!Number.isFinite(id)) return NextResponse.json({ error: "Neveljaven ID" }, { status: 400 });

  const r = await sql`SELECT * FROM prijave WHERE id = ${id} LIMIT 1;`;
  if (!r.rows[0]) return NextResponse.json({ error: "Ni najdeno" }, { status: 404 });
  return NextResponse.json({ prijava: r.rows[0] });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const admin = await pridobiTrenutniAdmin();
  if (!admin) return NextResponse.json({ error: "Nedovoljeno" }, { status: 401 });

  const id = Number(params.id);
  if (!Number.isFinite(id)) return NextResponse.json({ error: "Neveljaven ID" }, { status: 400 });

  const d = await req.json();
  try {
    await zagotoviModule();
  } catch (e) {
    console.error("zagotoviModule:", e);
  }

  // Samo interna opomba (hitro urejanje v Tečajnikih) — ostalih podatkov ne spreminja
  if (d.akcija === "opomba_interna") {
    const t = String(d.opomba_interna ?? "").trim();
    await sql`UPDATE prijave SET opomba_interna = ${t || null}, posodobljeno = NOW() WHERE id = ${id};`;
    return NextResponse.json({ uspeh: true, opomba_interna: t || null });
  }

  // Dodatna polja prijavnice (npr. Številka igralnice). Kot ob oddaji jih zapišemo
  // tudi na začetek opombe, da so vidna v obstoječih pogledih in e-mailih.
  let opomba: string | null = d.opomba || null;
  let dodatno: Record<string, string> | null | undefined = undefined;
  if (d.dodatno && typeof d.dodatno === "object") {
    const zbrano: Record<string, string> = {};
    for (const [k, v] of Object.entries(d.dodatno as Record<string, unknown>)) {
      const kljuc = String(k).trim();
      const vrednost = String(v ?? "").trim();
      if (kljuc && vrednost) zbrano[kljuc] = vrednost;
    }
    dodatno = Object.keys(zbrano).length ? zbrano : null;
    if (dodatno) {
      const vrstice = Object.entries(dodatno).map(([k, v]) => `${k}: ${v}`).join("\n");
      opomba = opomba ? `${vrstice}\n\n${opomba}` : vrstice;
    }
  }

  const cena =
    d.cena === "" || d.cena === null || d.cena === undefined ? null : Number(d.cena);

  await sql`
    UPDATE prijave SET
      program = ${d.program},
      otrok_ime = ${d.otrok_ime},
      otrok_priimek = ${d.otrok_priimek},
      otrok_rojstvo = ${d.otrok_rojstvo},
      otrok_znanje = ${d.otrok_znanje || null},
      starsi_ime = ${d.starsi_ime},
      starsi_priimek = ${d.starsi_priimek},
      email = ${d.email},
      telefon = ${d.telefon},
      naslov = ${d.naslov || null},
      posta = ${d.posta || null},
      opomba = ${opomba},
      termin = ${d.termin || null},
      cena = ${cena},
      status = ${d.status || "nova"},
      posodobljeno = NOW()
    WHERE id = ${id};
  `;

  if (dodatno !== undefined) {
    await sql`UPDATE prijave SET dodatno = ${dodatno ? JSON.stringify(dodatno) : null}::jsonb WHERE id = ${id};`;
  }
  if ("opomba_interna" in d) {
    const t = String(d.opomba_interna ?? "").trim();
    await sql`UPDATE prijave SET opomba_interna = ${t || null} WHERE id = ${id};`;
  }

  return NextResponse.json({ uspeh: true });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const admin = await pridobiTrenutniAdmin();
  if (!admin) return NextResponse.json({ error: "Nedovoljeno" }, { status: 401 });

  const id = Number(params.id);
  if (!Number.isFinite(id)) return NextResponse.json({ error: "Neveljaven ID" }, { status: 400 });

  // Pobriši še vse, kar visi na tej prijavi (plačila, prisotnost)
  try {
    await sql`DELETE FROM placila WHERE prijava_id = ${id};`;
    await sql`DELETE FROM prisotnost WHERE prijava_id = ${id};`;
  } catch (e) {
    console.error("Čiščenje ob brisanju prijave:", e);
  }
  await sql`DELETE FROM prijave WHERE id = ${id};`;
  return NextResponse.json({ uspeh: true });
}
