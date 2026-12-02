import { NextRequest, NextResponse } from "next/server";
import { sql } from "@vercel/postgres";
import { pridobiAdminaSPravicami } from "@/lib/auth";
import { imaPravico, jeAdmin, jeUcitelj } from "@/lib/pravice";
import { dovoljeniTermini, smeTermin, zagotoviUciteljskeTabele } from "@/lib/uciteljskiDostop";
import { odpriSrecanje, shraniVadbo, dodajGosta, odstraniIzSrecanja } from "@/lib/moduli";

// Telefonski vnos prisotnosti (učitelji in Alpska šola).
// Učitelj vidi samo skupine, ki so mu dodeljene; ostali vidijo vse.
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const revalidate = 0;

// Programi brez vadb (praznovanja, servis …) niso v prisotnosti
const BREZ_VADB = ["praznovanje-rojstnega-dne", "servis", "izposoja-opreme"];
const danes = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Ljubljana" });

async function uporabnik() {
  const a = await pridobiAdminaSPravicami();
  if (!a || !imaPravico(a, "prisotnost")) return null;
  await zagotoviUciteljskeTabele();
  return a;
}

export async function GET(req: NextRequest) {
  const a = await uporabnik();
  if (!a) return NextResponse.json({ error: "Ni dostopa" }, { status: 401 });
  const s = req.nextUrl.searchParams;
  try {
    // ---------- Iskanje otroka iz druge skupine (gost) ----------
    if (s.get("iskanje") !== null) {
      const termin_id = parseInt(s.get("skupina") || "0");
      if (!(await smeTermin(a, termin_id))) return NextResponse.json({ error: "Ni dostopa" }, { status: 403 });
      const q = `%${(s.get("iskanje") || "").trim()}%`;
      const r = await sql`
        SELECT p.id, p.otrok_ime, p.otrok_priimek, p.otrok_rojstvo::text AS otrok_rojstvo, p.otrok_znanje,
               p.starsi_ime, p.starsi_priimek, p.telefon, p.email, p.naslov, p.posta,
               p.opomba, p.opomba_interna, p.dodatno,
               COALESCE(t.naziv, 'Brez skupine') AS skupina
        FROM prijave p
        JOIN termini m ON m.id = ${termin_id}
        LEFT JOIN termini t ON t.id = p.termin_id
        WHERE p.program = m.program_slug
          AND COALESCE(p.status, '') <> 'preklicano'
          AND p.termin_id IS DISTINCT FROM ${termin_id}
          AND ((p.otrok_ime || ' ' || p.otrok_priimek) ILIKE ${q} OR (p.otrok_priimek || ' ' || p.otrok_ime) ILIKE ${q})
        ORDER BY p.otrok_priimek, p.otrok_ime
        LIMIT 30;`;
      return NextResponse.json({ otroci: r.rows });
    }

    // ---------- Ena skupina na en dan ----------
    if (s.get("skupina")) {
      const termin_id = parseInt(s.get("skupina")!);
      const datum = (s.get("datum") || danes()).slice(0, 10);
      if (!(await smeTermin(a, termin_id))) return NextResponse.json({ error: "Ni dostopa" }, { status: 403 });
      const t = await sql`
        SELECT t.id, t.naziv, t.program_slug, COALESCE(pg.naziv, t.program_slug) AS program_naziv,
               t.dan, t.ura, t.lokacija, t.ucitelj
        FROM termini t LEFT JOIN programi pg ON pg.slug = t.program_slug
        WHERE t.id = ${termin_id};`;
      if (!t.rows[0]) return NextResponse.json({ error: "Skupina ne obstaja" }, { status: 404 });
      const sr = await sql`
        SELECT id, trajanje_min, ucitelji, shranjeno_ob,
          (now() > GREATEST(ustvarjeno, datum::timestamp AT TIME ZONE 'Europe/Ljubljana') + interval '24 hours') AS zaklenjeno
        FROM srecanja WHERE termin_id = ${termin_id} AND datum = ${datum};`;
      const srecanje = sr.rows[0] || null;
      // Člani skupine + gostje tega dne
      const otroci = await sql`
        SELECT p.id, p.otrok_ime, p.otrok_priimek, p.otrok_rojstvo::text AS otrok_rojstvo, p.otrok_znanje,
               p.starsi_ime, p.starsi_priimek, p.telefon, p.email, p.naslov, p.posta,
               p.opomba, p.opomba_interna, p.dodatno,
               pr.prisoten, COALESCE(pr.gost, false) AS gost,
               CASE WHEN p.termin_id = ${termin_id} THEN NULL ELSE mt.naziv END AS maticna_skupina
        FROM prijave p
        LEFT JOIN prisotnost pr ON pr.prijava_id = p.id AND pr.srecanje_id = ${srecanje?.id ?? 0}
        LEFT JOIN termini mt ON mt.id = p.termin_id
        WHERE (p.termin_id = ${termin_id} AND COALESCE(p.status, '') <> 'preklicano')
           OR (pr.gost = true)
        ORDER BY p.otrok_priimek, p.otrok_ime;`;
      return NextResponse.json({
        skupina: t.rows[0],
        datum,
        srecanje,
        otroci: otroci.rows,
        admin: jeAdmin(a),
      });
    }

    // ---------- Seznam skupin ----------
    const dovoljeni = await dovoljeniTermini(a);
    const dan = danes();
    const r = await sql`
      SELECT t.id, t.naziv, t.program_slug, COALESCE(pg.naziv, t.program_slug) AS program_naziv,
             COALESCE(pg.vrstni_red, 9999) AS program_red,
             t.dan, t.ura, t.lokacija, t.ucitelj,
             (SELECT COUNT(*)::int FROM prijave p WHERE p.termin_id = t.id AND COALESCE(p.status, '') <> 'preklicano') AS st_otrok,
             sd.id AS danes_id, sd.shranjeno_ob AS danes_shranjeno,
             (SELECT COUNT(*)::int FROM prisotnost x WHERE x.srecanje_id = sd.id AND x.prisoten) AS danes_prisotnih,
             (SELECT MAX(s2.datum)::text FROM srecanja s2 WHERE s2.termin_id = t.id AND s2.shranjeno_ob IS NOT NULL) AS zadnja_vadba
      FROM termini t
      LEFT JOIN programi pg ON pg.slug = t.program_slug
      LEFT JOIN srecanja sd ON sd.termin_id = t.id AND sd.datum = ${dan}
      WHERE (${dovoljeni === null} OR t.id = ANY(string_to_array(${(dovoljeni || []).join(",") || "0"}, ',')::int[]))
      ORDER BY COALESCE(pg.vrstni_red, 9999), t.program_slug, t.vrstni_red, t.id;`;
    const skupine = r.rows.filter((x: any) =>
      dovoljeni !== null ? true : x.st_otrok > 0 && !BREZ_VADB.includes(x.program_slug)
    );
    return NextResponse.json({
      jaz: { ime: a.ime, vloga: a.vloga, admin: jeAdmin(a), ucitelj: jeUcitelj(a) },
      danes: dan,
      skupine,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Napaka" }, { status: 500 });
  }
}

// POST { termin_id, datum, trajanje_min?, prisotnost: [{ prijava_id, prisoten, gost }] }
// Shrani celo vadbo: ustvari jo (če je še ni), doda goste, zapiše kljukice.
export async function POST(req: NextRequest) {
  const a = await uporabnik();
  if (!a) return NextResponse.json({ error: "Ni dostopa" }, { status: 401 });
  try {
    const d = await req.json();
    const termin_id = parseInt(d.termin_id);
    const datum = String(d.datum || "").slice(0, 10);
    if (!termin_id || !/^\d{4}-\d{2}-\d{2}$/.test(datum)) return NextResponse.json({ error: "Manjka skupina ali datum" }, { status: 400 });
    if (!(await smeTermin(a, termin_id))) return NextResponse.json({ error: "Ni dostopa do te skupine." }, { status: 403 });
    if (datum > danes()) return NextResponse.json({ error: "Prisotnosti za prihodnji dan še ne moreš vpisati." }, { status: 400 });

    const t = await sql`SELECT program_slug FROM termini WHERE id = ${termin_id};`;
    if (!t.rows[0]) return NextResponse.json({ error: "Skupina ne obstaja" }, { status: 404 });
    const srecanje = await odpriSrecanje(t.rows[0].program_slug, termin_id, datum);

    const z = await sql`
      SELECT (now() > GREATEST(ustvarjeno, datum::timestamp AT TIME ZONE 'Europe/Ljubljana') + interval '24 hours') AS zaklenjeno,
             ucitelji, trajanje_min
      FROM srecanja WHERE id = ${srecanje.id};`;
    if (z.rows[0]?.zaklenjeno && !jeAdmin(a)) {
      return NextResponse.json({ error: "Vadba je zaklenjena (več kot 24 ur). Spremeni jo lahko samo Alpska šola." }, { status: 403 });
    }

    const vrstice: { prijava_id: number; prisoten: boolean; gost?: boolean }[] = Array.isArray(d.prisotnost) ? d.prisotnost : [];
    // Gostje: dodaj nove, odstrani tiste, ki jih ni več na seznamu
    const gostjeZdaj = vrstice.filter((v) => v.gost).map((v) => Number(v.prijava_id));
    const prej = await sql<{ prijava_id: number }>`SELECT prijava_id FROM prisotnost WHERE srecanje_id = ${srecanje.id} AND gost = true;`;
    for (const g of prej.rows) if (!gostjeZdaj.includes(g.prijava_id)) await odstraniIzSrecanja(srecanje.id, g.prijava_id);
    for (const g of gostjeZdaj) await dodajGosta(srecanje.id, g);

    // Učitelj, ki vpisuje, se doda med učitelje vadbe (za ure)
    const imena = String(z.rows[0]?.ucitelji || "").split(";").map((x) => x.trim()).filter(Boolean);
    if (jeUcitelj(a) && !imena.includes(a.ime)) imena.push(a.ime);

    await shraniVadbo({
      srecanje_id: srecanje.id,
      ucitelji: imena.join(";"),
      trajanje_min: parseInt(d.trajanje_min) || z.rows[0]?.trajanje_min || 60,
      opomba: srecanje.opomba || null,
      prisotnost: vrstice.map((v) => ({ prijava_id: Number(v.prijava_id), prisoten: !!v.prisoten })),
    });
    await sql`UPDATE srecanja SET shranjeno_ob = now() WHERE id = ${srecanje.id};`;
    return NextResponse.json({ ok: true, srecanje_id: srecanje.id });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Napaka" }, { status: 500 });
  }
}
