// lib/uciteljskiDostop.ts — učitelji z lastno prijavo, vabila (nastavitev gesla)
// in dodelitev skupin. Učitelj vidi in vpisuje prisotnost samo svojih skupin.
// Tabele se ustvarijo same ob prvem klicu.

import { sql } from "@vercel/postgres";
import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { zagotoviModule, dodajUcitelja } from "./moduli";

let izvedeno = false;

export async function zagotoviUciteljskeTabele() {
  if (izvedeno) return;
  await zagotoviModule();
  await sql`ALTER TABLE admini ADD COLUMN IF NOT EXISTS pravice TEXT;`;
  // Zaposleni s prisotnostjo: true = vidi vse skupine, false = samo dodeljene (učitelj vedno samo dodeljene)
  await sql`ALTER TABLE admini ADD COLUMN IF NOT EXISTS vse_skupine BOOLEAN DEFAULT true;`;
  // Katera skupina (termin) ima katere učitelje (uporabnike)
  await sql`
    CREATE TABLE IF NOT EXISTS skupina_ucitelji (
      termin_id INT NOT NULL,
      admin_id INT NOT NULL,
      PRIMARY KEY (termin_id, admin_id)
    );`;
  // Enkratne povezave za nastavitev gesla (vabilo ali pozabljeno geslo)
  await sql`
    CREATE TABLE IF NOT EXISTS vabila (
      zeton TEXT PRIMARY KEY,
      admin_id INT NOT NULL,
      potece TIMESTAMPTZ NOT NULL,
      uporabljeno BOOLEAN NOT NULL DEFAULT false,
      ustvarjeno TIMESTAMPTZ NOT NULL DEFAULT now()
    );`;
  // Kdaj je bila vadba shranjena (da vemo, ali je že vpisana)
  await sql`ALTER TABLE srecanja ADD COLUMN IF NOT EXISTS shranjeno_ob TIMESTAMPTZ;`;
  izvedeno = true;
}

// ---------- VABILA ----------

export async function ustvariZeton(admin_id: number, dni = 7) {
  await zagotoviUciteljskeTabele();
  const zeton = randomBytes(24).toString("hex");
  await sql`
    INSERT INTO vabila (zeton, admin_id, potece)
    VALUES (${zeton}, ${admin_id}, now() + make_interval(days => ${dni}));`;
  return zeton;
}

export async function preberiZeton(zeton: string) {
  await zagotoviUciteljskeTabele();
  const r = await sql<{ admin_id: number; ime: string; email: string; veljaven: boolean }>`
    SELECT v.admin_id, a.ime, a.email, (NOT v.uporabljeno AND v.potece > now()) AS veljaven
    FROM vabila v JOIN admini a ON a.id = v.admin_id
    WHERE v.zeton = ${zeton};`;
  return r.rows[0] || null;
}

export async function porabiZeton(zeton: string, geslo: string) {
  const z = await preberiZeton(zeton);
  if (!z || !z.veljaven) throw new Error("Povezava ni več veljavna. Prosi Alpsko šolo za novo.");
  const hash = await bcrypt.hash(geslo, 10);
  await sql`UPDATE admini SET geslo_hash = ${hash} WHERE id = ${z.admin_id};`;
  await sql`UPDATE vabila SET uporabljeno = true WHERE admin_id = ${z.admin_id};`;
  return z;
}

// Nova oseba (učitelj, zaposleni ali admin): račun brez znanega gesla — geslo si nastavi prek povezave
export async function ustvariUcitelja(ime: string, email: string, vloga = "ucitelj", pravice: string[] = ["prisotnost"]) {
  await zagotoviUciteljskeTabele();
  const naslov = email.trim().toLowerCase();
  const obstaja = await sql`SELECT id FROM admini WHERE lower(email) = ${naslov};`;
  if (obstaja.rows.length) throw new Error("Uporabnik s tem e-naslovom že obstaja.");
  const nakljucno = await bcrypt.hash(randomBytes(24).toString("hex"), 10);
  const r = await sql<{ id: number }>`
    INSERT INTO admini (ime, email, geslo_hash, vloga, pravice)
    VALUES (${ime.trim()}, ${naslov}, ${nakljucno}, ${vloga}, ${vloga === "admin" ? null : JSON.stringify(pravice)})
    RETURNING id;`;
  // Učitelje tudi na seznam učiteljev (za ure in izplačila)
  if (vloga === "ucitelj") await dodajUcitelja(ime);
  return r.rows[0].id;
}

// ---------- DODELITEV SKUPIN ----------

// ID-ji skupin (terminov), ki jih sme učitelj videti; null = vse (admin, zaposleni)
export async function dovoljeniTermini(a: { id: number; vloga?: string } | null): Promise<number[] | null> {
  if (!a) return [];
  if (a.vloga === "admin") return null;
  await zagotoviUciteljskeTabele();
  if (a.vloga !== "ucitelj") {
    const v = await sql<{ vse_skupine: boolean | null }>`SELECT vse_skupine FROM admini WHERE id = ${a.id};`;
    if (v.rows[0]?.vse_skupine !== false) return null;
  }
  const r = await sql<{ termin_id: number }>`SELECT termin_id FROM skupina_ucitelji WHERE admin_id = ${a.id};`;
  return r.rows.map((x) => x.termin_id);
}

export async function smeTermin(a: { id: number; vloga?: string } | null, termin_id: number) {
  const d = await dovoljeniTermini(a);
  return d === null || d.includes(termin_id);
}

export async function smeSrecanje(a: { id: number; vloga?: string } | null, srecanje_id: number) {
  const d = await dovoljeniTermini(a);
  if (d === null) return true;
  const r = await sql<{ termin_id: number }>`SELECT termin_id FROM srecanja WHERE id = ${srecanje_id};`;
  return !!r.rows[0] && d.includes(r.rows[0].termin_id);
}

// Učitelji (uporabniki) po skupinah: { termin_id: [{id, ime}] }
export async function uciteljiSkupin(termin_ids: number[]) {
  await zagotoviUciteljskeTabele();
  if (!termin_ids.length) return {} as Record<number, { id: number; ime: string }[]>;
  const r = await sql<{ termin_id: number; id: number; ime: string }>`
    SELECT su.termin_id, a.id, a.ime FROM skupina_ucitelji su
    JOIN admini a ON a.id = su.admin_id
    WHERE su.termin_id = ANY(string_to_array(${termin_ids.join(",")}, ',')::int[])
    ORDER BY a.ime;`;
  const m: Record<number, { id: number; ime: string }[]> = {};
  for (const v of r.rows) (m[v.termin_id] ||= []).push({ id: v.id, ime: v.ime });
  return m;
}

// Nastavi učitelje skupine; v termin.ucitelj zapiše imena (privzeto na vsaki vadbi)
export async function nastaviUciteljeSkupine(termin_id: number, admin_ids: number[], dodatnaImena: string[] = []) {
  await zagotoviUciteljskeTabele();
  await sql`DELETE FROM skupina_ucitelji WHERE termin_id = ${termin_id};`;
  const imena: string[] = [];
  for (const id of Array.from(new Set(admin_ids))) {
    const a = await sql<{ ime: string }>`SELECT ime FROM admini WHERE id = ${id};`;
    if (!a.rows[0]) continue;
    await sql`INSERT INTO skupina_ucitelji (termin_id, admin_id) VALUES (${termin_id}, ${id}) ON CONFLICT DO NOTHING;`;
    imena.push(a.rows[0].ime);
    await dodajUcitelja(a.rows[0].ime);
  }
  for (const i of dodatnaImena.map((x) => x.trim()).filter(Boolean)) if (!imena.includes(i)) imena.push(i);
  await sql`UPDATE termini SET ucitelj = ${imena.join(";") || null} WHERE id = ${termin_id};`;
}

// Uporabniki, ki jih lahko dodelimo skupini (učitelji in ostali uporabniki)
export async function moznUcitelji() {
  await zagotoviUciteljskeTabele();
  const r = await sql<{ id: number; ime: string; email: string; vloga: string }>`
    SELECT id, ime, email, vloga FROM admini ORDER BY (vloga = 'ucitelj') DESC, ime;`;
  return r.rows;
}

// ---------- SKUPINE, KI JIH OSEBA VIDI (urejanje pri Uporabnikih) ----------

const BREZ_VADB = ["praznovanje-rojstnega-dne", "servis", "izposoja-opreme"];

// Vse skupine za izbiro (po programih)
export async function vseSkupineZaIzbiro() {
  await zagotoviUciteljskeTabele();
  const r = await sql<{ id: number; naziv: string; program_slug: string; program_naziv: string; st_otrok: number }>`
    SELECT t.id, t.naziv, t.program_slug, COALESCE(pg.naziv, t.program_slug) AS program_naziv,
      (SELECT COUNT(*)::int FROM prijave p WHERE p.termin_id = t.id AND COALESCE(p.status, '') <> 'preklicano') AS st_otrok
    FROM termini t LEFT JOIN programi pg ON pg.slug = t.program_slug
    WHERE (t.datum_do IS NULL OR t.datum_do >= current_date - 60)
    ORDER BY COALESCE(pg.vrstni_red, 9999), t.program_slug, t.vrstni_red, t.id;`;
  return r.rows.filter((x) => !BREZ_VADB.includes(x.program_slug));
}

export async function skupineOsebe(admin_id: number) {
  await zagotoviUciteljskeTabele();
  const a = await sql<{ vse_skupine: boolean | null; vloga: string }>`SELECT vse_skupine, vloga FROM admini WHERE id = ${admin_id};`;
  const r = await sql<{ termin_id: number }>`SELECT termin_id FROM skupina_ucitelji WHERE admin_id = ${admin_id};`;
  return {
    vse_skupine: a.rows[0]?.vloga === "ucitelj" ? false : a.rows[0]?.vse_skupine !== false,
    termin_ids: r.rows.map((x) => x.termin_id),
  };
}

// Nastavi, katere skupine oseba vidi. Pri učiteljih se ime zapiše tudi med učitelje skupine.
export async function nastaviSkupineOsebe(admin_id: number, vse: boolean, termin_ids: number[]) {
  await zagotoviUciteljskeTabele();
  const a = await sql<{ ime: string; vloga: string }>`SELECT ime, vloga FROM admini WHERE id = ${admin_id};`;
  if (!a.rows[0]) return;
  const { ime, vloga } = a.rows[0];
  const ucitelj = vloga === "ucitelj";
  await sql`UPDATE admini SET vse_skupine = ${ucitelj ? false : vse} WHERE id = ${admin_id};`;
  const prej = (await sql<{ termin_id: number }>`SELECT termin_id FROM skupina_ucitelji WHERE admin_id = ${admin_id};`).rows.map((x) => x.termin_id);
  const nove = ucitelj || !vse ? Array.from(new Set(termin_ids.map(Number).filter(Boolean))) : prej;
  await sql`DELETE FROM skupina_ucitelji WHERE admin_id = ${admin_id};`;
  for (const t of nove) await sql`INSERT INTO skupina_ucitelji (termin_id, admin_id) VALUES (${t}, ${admin_id}) ON CONFLICT DO NOTHING;`;
  if (!ucitelj) return;
  await dodajUcitelja(ime);
  // Ime učitelja v termin.ucitelj (privzeto na vsaki vadbi): dodaj pri novih, odstrani pri odvzetih
  for (const t of Array.from(new Set([...prej, ...nove]))) {
    const r = await sql<{ ucitelj: string | null }>`SELECT ucitelj FROM termini WHERE id = ${t};`;
    if (!r.rows[0]) continue;
    let imena = (r.rows[0].ucitelj || "").split(";").map((x) => x.trim()).filter(Boolean);
    imena = imena.filter((i) => i !== ime);
    if (nove.includes(t)) imena.push(ime);
    await sql`UPDATE termini SET ucitelj = ${imena.join(";") || null} WHERE id = ${t};`;
  }
}
