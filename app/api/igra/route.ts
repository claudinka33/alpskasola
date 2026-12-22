import { NextRequest, NextResponse } from "next/server";
import { sql } from "@vercel/postgres";
import { preveriVoznjo } from "@/lib/igraPreveri";

// Lestvica in sence za igro ALPI Rogla Challenge (/igra).
// GET ?ping=1          → preveri, da API deluje
// GET ?k=ski_sl        → rezultati za disciplino + progo (brez posnetkov)
// GET ?senca=<id>      → posnetek vožnje (senca) enega rezultata
// GET ?voznje=<ime>    → zadnjih 10 voženj igralca (tudi DSQ)
// POST {voznja:{...}}  → shrani posnetek končane vožnje
// POST {id,k,name,...} → shrani rezultat, če je boljši od prejšnjega istega imena
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const revalidate = 0;

const PROGE = ["sl", "gs", "sg", "dh", "kombi", "park", "free"];
const DISC = ["ski", "board"];
const BOARD_PROGE = ["sl", "gs", "park", "free"];

let pripravljeno = false;
async function tabela() {
  if (pripravljeno) return;
  await sql`
    CREATE TABLE IF NOT EXISTS igra_rezultati (
      id TEXT PRIMARY KEY,
      k TEXT NOT NULL,
      ime TEXT NOT NULL,
      val DOUBLE PRECISION NOT NULL,
      cas DOUBLE PRECISION,
      zetoni INT,
      datum DATE NOT NULL DEFAULT CURRENT_DATE,
      senca JSONB,
      ustvarjeno TIMESTAMPTZ NOT NULL DEFAULT now()
    );`;
  await sql`CREATE INDEX IF NOT EXISTS igra_rezultati_k ON igra_rezultati (k);`;
  await sql`ALTER TABLE igra_rezultati ADD COLUMN IF NOT EXISTS dres TEXT;`;
  await sql`
    CREATE TABLE IF NOT EXISTS igra_voznje (
      id BIGSERIAL PRIMARY KEY,
      ime TEXT,
      k TEXT NOT NULL,
      cas DOUBLE PRECISION,
      dsq BOOLEAN,
      kombi_del TEXT,
      posnetek JSONB NOT NULL,
      vratca JSONB,
      ustvarjeno TIMESTAMPTZ NOT NULL DEFAULT now()
    );`;
  await sql`CREATE INDEX IF NOT EXISTS igra_voznje_ime ON igra_voznje (lower(ime));`;
  pripravljeno = true;
}

const jeKljuc = (k: string) => {
  const [d, m] = k.split("_");
  return DISC.includes(d) && PROGE.includes(m) && (d === "ski" || BOARD_PROGE.includes(m)) && k === `${d}_${m}`;
};

export async function GET(req: NextRequest) {
  const s = req.nextUrl.searchParams;
  try {
    await tabela();
    if (s.get("ping")) return NextResponse.json({ ok: true });

    const senca = s.get("senca");
    if (senca) {
      const r = await sql`SELECT senca FROM igra_rezultati WHERE id = ${senca} LIMIT 1;`;
      return NextResponse.json({ ghost: r.rows[0]?.senca ?? null });
    }

    // ?voznje=<ime in priimek> → zadnje vožnje tega igralca (tudi DSQ), za popravke senc
    const vi = s.get("voznje");
    if (vi) {
      const r = await sql`SELECT id, ime, k, cas, dsq, kombi_del, posnetek, vratca, ustvarjeno FROM igra_voznje
        WHERE lower(ime) = lower(${vi}) ORDER BY ustvarjeno DESC LIMIT 10;`;
      return NextResponse.json({ voznje: r.rows });
    }

    const k = s.get("k") || "";
    if (!jeKljuc(k)) return NextResponse.json({ rows: [] });
    const park = k.endsWith("_park");
    const r = park
      ? await sql`SELECT id, k, ime, val, cas, zetoni, dres, datum::text AS datum FROM igra_rezultati WHERE k = ${k} ORDER BY val DESC LIMIT 1000;`
      : await sql`SELECT id, k, ime, val, cas, zetoni, dres, datum::text AS datum FROM igra_rezultati WHERE k = ${k} ORDER BY val ASC LIMIT 1000;`;
    const rows = r.rows.map((x) => ({
      id: x.id,
      k: x.k,
      name: x.ime,
      val: Number(x.val),
      t: x.cas == null ? null : Number(x.cas),
      coins: x.zetoni,
      dres: x.dres ?? null,
      date: x.datum,
    }));
    return NextResponse.json({ rows });
  } catch (e) {
    console.error("igra GET", e);
    return NextResponse.json({ error: "Napaka" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await tabela();
    const b = await req.json();

    // Vsaka končana vožnja (tudi DSQ) — shrani se posnetek, da ga trener lahko popravi
    if (b.voznja) {
      const v = b.voznja;
      const kk = String(v.k || "");
      const rec = v.rec;
      if (!jeKljuc(kk) || !Array.isArray(rec) || rec.length > 8 * 6000 || !rec.every((n: unknown) => Number.isInteger(n)))
        return NextResponse.json({ ok: false }, { status: 400 });
      const vr = Array.isArray(v.gates) && v.gates.length <= 200 ? JSON.stringify(v.gates) : null;
      const im = String(v.name || "").replace(/\s+/g, " ").trim().slice(0, 40) || null;
      await sql`INSERT INTO igra_voznje (ime, k, cas, dsq, kombi_del, posnetek, vratca)
        VALUES (${im}, ${kk}, ${Number(v.t) || null}, ${!!v.dsq}, ${v.kombi ? String(v.kombi).slice(0, 10) : null}, ${JSON.stringify({ st: 8, g: rec })}::jsonb, ${vr}::jsonb);`;
      await sql`DELETE FROM igra_voznje WHERE id < (SELECT COALESCE(MAX(id), 0) - 2000 FROM igra_voznje);`;
      return NextResponse.json({ ok: true });
    }

    const k = String(b.k || "");
    const ime = String(b.name || "").replace(/\s+/g, " ").trim().slice(0, 40);
    const id = String(b.id || "");
    const val = Number(b.val);
    const cas = Number(b.t);
    const zetoni = Number.isFinite(Number(b.coins)) ? Math.round(Number(b.coins)) : null;
    const park = k.endsWith("_park");
    const dres = String(b.dres || "").replace(/\s+/g, " ").trim().slice(0, 12) || null;

    if (!jeKljuc(k)) return NextResponse.json({ error: "Napačna proga" }, { status: 400 });
    if (ime.length < 3 || !ime.includes(" ")) return NextResponse.json({ error: "Vpiši ime in priimek" }, { status: 400 });
    if (!id.startsWith(k + "_") || !/^[a-z0-9_-]{3,80}$/.test(id)) return NextResponse.json({ error: "Napačen id" }, { status: 400 });
    if (!Number.isFinite(val) || (park ? val < 0 || val > 200000 : val < 5 || val > 100000))
      return NextResponse.json({ error: "Napačen rezultat" }, { status: 400 });

    // Senca: { st: 8, g: [cela števila] } — največ ~10 minut vožnje
    let senca: { st: number; g: number[] } | null = null;
    const g = b.ghost;
    if (g && Array.isArray(g.g) && g.g.length <= 8 * 6000 && g.g.every((n: unknown) => Number.isInteger(n))) {
      senca = { st: g.st === 8 ? 8 : 7, g: g.g };
    }

    // Preverjanje na strežniku: vratca, čas in hitrost iz posnetka vožnje
    const napaka = preveriVoznjo(k, val, senca);
    if (napaka) {
      console.warn("igra: zavrnjena vožnja", k, ime, val, napaka);
      return NextResponse.json({ error: "Vožnja ni veljavna (" + napaka + ")" }, { status: 400 });
    }

    const prej = await sql`SELECT val FROM igra_rezultati WHERE id = ${id} LIMIT 1;`;
    if (prej.rows.length) {
      const stari = Number(prej.rows[0].val);
      const boljsi = park ? val > stari : val < stari;
      if (!boljsi) return NextResponse.json({ ok: true, shranjeno: false });
    }
    const sencaJson = senca ? JSON.stringify(senca) : null;
    await sql`
      INSERT INTO igra_rezultati (id, k, ime, val, cas, zetoni, senca, dres, datum)
      VALUES (${id}, ${k}, ${ime}, ${val}, ${Number.isFinite(cas) ? cas : null}, ${zetoni}, ${sencaJson}::jsonb, ${dres}, CURRENT_DATE)
      ON CONFLICT (id) DO UPDATE SET ime = EXCLUDED.ime, val = EXCLUDED.val, cas = EXCLUDED.cas,
        zetoni = EXCLUDED.zetoni, senca = EXCLUDED.senca, dres = EXCLUDED.dres,
        datum = CURRENT_DATE, ustvarjeno = now();`;
    return NextResponse.json({ ok: true, shranjeno: true });
  } catch (e) {
    console.error("igra POST", e);
    return NextResponse.json({ error: "Napaka" }, { status: 500 });
  }
}
