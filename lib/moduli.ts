// lib/moduli.ts — prisotnost, plačila, učitelji, oznake terminov in email predloge.
// Tabele in stolpci se ustvarijo sami ob prvem klicu — ročnega SQL-a ni treba.

import { sql } from "@vercel/postgres";

let izvedeno = false;

export async function zagotoviModule() {
  if (izvedeno) return;

  // Oznaka termina za ciljano pošiljanje emailov
  await sql`ALTER TABLE termini ADD COLUMN IF NOT EXISTS oznaka TEXT;`;
  // Stalni učitelj skupine (privzeto se vpiše na vsako vadbo te skupine)
  await sql`ALTER TABLE termini ADD COLUMN IF NOT EXISTS ucitelj TEXT;`;

  // Povezava prijave na konkreten termin + oznaka, ki jo je prijava dobila
  await sql`ALTER TABLE prijave ADD COLUMN IF NOT EXISTS termin_id INT;`;
  await sql`ALTER TABLE prijave ADD COLUMN IF NOT EXISTS oznaka TEXT;`;
  // Interna opomba Alpske šole (Zoja) — starši je ne vidijo
  await sql`ALTER TABLE prijave ADD COLUMN IF NOT EXISTS opomba_interna TEXT;`;

  // Učitelji — seznam se dopolnjuje sproti, ko Zoja vpiše novo ime
  await sql`
    CREATE TABLE IF NOT EXISTS ucitelji (
      id SERIAL PRIMARY KEY,
      ime TEXT NOT NULL UNIQUE,
      aktiven BOOLEAN NOT NULL DEFAULT true,
      ustvarjeno TIMESTAMPTZ NOT NULL DEFAULT now()
    );`;

  // Srečanja — ena vadba enega termina na določen datum
  await sql`
    CREATE TABLE IF NOT EXISTS srecanja (
      id SERIAL PRIMARY KEY,
      program_slug TEXT NOT NULL,
      termin_id INT NOT NULL,
      datum DATE NOT NULL,
      ucitelji TEXT NOT NULL DEFAULT '',
      trajanje_min INT NOT NULL DEFAULT 60,
      opomba TEXT,
      ustvarjeno TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (termin_id, datum)
    );`;

  // Prisotnost — ena vrstica na otroka na srečanje
  await sql`
    CREATE TABLE IF NOT EXISTS prisotnost (
      id SERIAL PRIMARY KEY,
      srecanje_id INT NOT NULL REFERENCES srecanja(id) ON DELETE CASCADE,
      prijava_id INT NOT NULL,
      prisoten BOOLEAN NOT NULL DEFAULT false,
      gost BOOLEAN NOT NULL DEFAULT false,
      opomba TEXT,
      UNIQUE (srecanje_id, prijava_id)
    );`;

  // Plačila — ena vrstica na otroka na mesec (npr. '2026-10')
  await sql`
    CREATE TABLE IF NOT EXISTS placila (
      id SERIAL PRIMARY KEY,
      prijava_id INT NOT NULL,
      mesec TEXT NOT NULL,
      placano BOOLEAN NOT NULL DEFAULT false,
      znesek NUMERIC(10,2),
      datum DATE,
      opomba TEXT,
      posodobljeno TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (prijava_id, mesec)
    );`;

  // Nastavitve plačil po programu — obdobje in privzeti mesečni znesek
  await sql`
    CREATE TABLE IF NOT EXISTS placila_nastavitve (
      program_slug TEXT PRIMARY KEY,
      mesec_od TEXT NOT NULL DEFAULT '2026-10',
      mesec_do TEXT NOT NULL DEFAULT '2027-05',
      privzeti_znesek NUMERIC(10,2)
    );`;
  // Način plačevanja: 'mesecno' (npr. Športna abeceda) ali 'enkratno' (npr. plavalni tečaj)
  await sql`ALTER TABLE placila_nastavitve ADD COLUMN IF NOT EXISTS nacin TEXT NOT NULL DEFAULT 'mesecno';`;

  // Blok-zapis kampanje, da jo je mogoče kasneje podvojiti in urejati
  await sql`ALTER TABLE kampanje ADD COLUMN IF NOT EXISTS bloki TEXT;`;

  // Shranjene predloge emailov
  await sql`
    CREATE TABLE IF NOT EXISTS email_predloge (
      id SERIAL PRIMARY KEY,
      naziv TEXT NOT NULL,
      zadeva TEXT NOT NULL DEFAULT '',
      naslov TEXT,
      vsebina TEXT NOT NULL DEFAULT '',
      bloki TEXT,
      ustvarjeno TIMESTAMPTZ NOT NULL DEFAULT now()
    );`;
  await sql`ALTER TABLE email_predloge ADD COLUMN IF NOT EXISTS bloki TEXT;`;

  // Naložene datoteke (slike, PDF) za uporabo v emailih
  await sql`
    CREATE TABLE IF NOT EXISTS datoteke (
      id SERIAL PRIMARY KEY,
      ime TEXT NOT NULL,
      tip TEXT NOT NULL,
      velikost INT NOT NULL,
      vsebina BYTEA NOT NULL,
      ustvarjeno TIMESTAMPTZ NOT NULL DEFAULT now()
    );`;

  // Izplačila učiteljem — ena vrstica na učitelja na mesec (npr. '2026-11')
  await sql`
    CREATE TABLE IF NOT EXISTS izplacila_uciteljev (
      id SERIAL PRIMARY KEY,
      ime TEXT NOT NULL,
      mesec TEXT NOT NULL,
      izplacano BOOLEAN NOT NULL DEFAULT false,
      znesek NUMERIC(10,2),
      datum DATE,
      opomba TEXT,
      posodobljeno TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (ime, mesec)
    );`;

  izvedeno = true;
}

// ---------- TIPI ----------

export type Ucitelj = { id: number; ime: string; aktiven: boolean };

export type Srecanje = {
  id: number;
  program_slug: string;
  termin_id: number;
  datum: string;
  ucitelji: string;
  trajanje_min: number;
  opomba: string | null;
};

export type PrisotnostVrstica = {
  id: number | null;
  prijava_id: number;
  otrok_ime: string;
  otrok_priimek: string;
  prisoten: boolean;
  gost: boolean;
  opomba: string | null;
  maticni_termin_id: number | null;
  starsi_ime?: string | null;
  starsi_priimek?: string | null;
  email?: string | null;
  telefon?: string | null;
};

export type Placilo = {
  id: number;
  prijava_id: number;
  mesec: string;
  placano: boolean;
  znesek: string | null;
  datum: string | null;
  opomba: string | null;
};

export type EmailPredloga = {
  id: number;
  naziv: string;
  zadeva: string;
  naslov: string | null;
  vsebina: string;
  bloki: string | null;
  ustvarjeno: string;
};

// ---------- UČITELJI ----------

export async function pridobiUcitelje() {
  await zagotoviModule();
  const r = await sql<Ucitelj>`SELECT id, ime, aktiven FROM ucitelji ORDER BY ime;`;
  return r.rows;
}

export async function dodajUcitelja(ime: string) {
  await zagotoviModule();
  const cist = ime.trim();
  if (!cist) return null;
  const r = await sql<Ucitelj>`
    INSERT INTO ucitelji (ime) VALUES (${cist})
    ON CONFLICT (ime) DO UPDATE SET aktiven = true
    RETURNING id, ime, aktiven;`;
  return r.rows[0];
}

export async function izbrisiUcitelja(id: number) {
  await zagotoviModule();
  await sql`DELETE FROM ucitelji WHERE id = ${id};`;
}

// Popravi ime učitelja — tudi na vseh preteklih vadbah in izplačilih, da ure ostanejo skupaj.
// Če novo ime že obstaja (npr. tipkarska napaka + pravilno ime), se oba združita.
export async function preimenujUcitelja(id: number, novoIme: string) {
  await zagotoviModule();
  const novo = novoIme.trim();
  if (!novo) throw new Error("Manjka ime");
  const r = await sql<{ ime: string }>`SELECT ime FROM ucitelji WHERE id = ${id};`;
  const staro = r.rows[0]?.ime;
  if (!staro) throw new Error("Učitelj ne obstaja");
  if (staro === novo) return;

  const obstaja = await sql`SELECT id FROM ucitelji WHERE ime = ${novo} AND id <> ${id};`;
  if (obstaja.rows.length) {
    await sql`DELETE FROM ucitelji WHERE id = ${id};`;
    await sql`UPDATE ucitelji SET aktiven = true WHERE ime = ${novo};`;
  } else {
    await sql`UPDATE ucitelji SET ime = ${novo} WHERE id = ${id};`;
  }

  await sql`
    UPDATE srecanja
    SET ucitelji = array_to_string(
      ARRAY(SELECT DISTINCT x FROM unnest(array_replace(string_to_array(ucitelji, ';'), ${staro}::text, ${novo}::text)) AS x WHERE x <> ''),
      ';')
    WHERE ${staro}::text = ANY(string_to_array(ucitelji, ';'));`;

  await sql`
    UPDATE izplacila_uciteljev i SET ime = ${novo}
    WHERE i.ime = ${staro}
      AND NOT EXISTS (SELECT 1 FROM izplacila_uciteljev j WHERE j.ime = ${novo} AND j.mesec = i.mesec);`;
  await sql`DELETE FROM izplacila_uciteljev WHERE ime = ${staro};`;
}

// ---------- SREČANJA IN PRISOTNOST ----------

export async function pridobiSrecanja(termin_id: number) {
  await zagotoviModule();
  const r = await sql<Srecanje>`
    SELECT * FROM srecanja WHERE termin_id = ${termin_id} ORDER BY datum DESC;`;
  return r.rows;
}

// Odpre (ali najde) srečanje in poskrbi, da ima vrstico vsak prijavljen otrok.
export async function odpriSrecanje(program_slug: string, termin_id: number, datum: string) {
  await zagotoviModule();
  const obstoj = await sql<Srecanje>`
    SELECT * FROM srecanja WHERE termin_id = ${termin_id} AND datum = ${datum};`;
  let srecanje = obstoj.rows[0];
  if (!srecanje) {
    const t = await sql<{ ucitelj: string | null }>`SELECT ucitelj FROM termini WHERE id = ${termin_id};`;
    const privzetiUcitelj = t.rows[0]?.ucitelj || "";
    const nov = await sql<Srecanje>`
      INSERT INTO srecanja (program_slug, termin_id, datum, ucitelji)
      VALUES (${program_slug}, ${termin_id}, ${datum}, ${privzetiUcitelj})
      RETURNING *;`;
    srecanje = nov.rows[0];
  }
  // Vsak otrok, ki je prijavljen na ta termin, dobi vrstico (privzeto odsoten).
  await sql`
    INSERT INTO prisotnost (srecanje_id, prijava_id, prisoten, gost)
    SELECT ${srecanje.id}, p.id, false, false
    FROM prijave p
    WHERE p.termin_id = ${termin_id} AND COALESCE(p.status, '') <> 'preklicano'
    ON CONFLICT (srecanje_id, prijava_id) DO NOTHING;`;
  return srecanje;
}

export async function pridobiPrisotnost(srecanje_id: number) {
  await zagotoviModule();
  const r = await sql<PrisotnostVrstica>`
    SELECT pr.id, pr.prijava_id, p.otrok_ime, p.otrok_priimek,
           pr.prisoten, pr.gost, pr.opomba, p.termin_id AS maticni_termin_id,
           p.starsi_ime, p.starsi_priimek, p.email, p.telefon
    FROM prisotnost pr
    JOIN prijave p ON p.id = pr.prijava_id
    WHERE pr.srecanje_id = ${srecanje_id}
    ORDER BY p.otrok_priimek, p.otrok_ime;`;
  return r.rows;
}

export async function nastaviPrisotnost(srecanje_id: number, prijava_id: number, prisoten: boolean) {
  await zagotoviModule();
  await sql`
    INSERT INTO prisotnost (srecanje_id, prijava_id, prisoten)
    VALUES (${srecanje_id}, ${prijava_id}, ${prisoten})
    ON CONFLICT (srecanje_id, prijava_id) DO UPDATE SET prisoten = EXCLUDED.prisoten;`;
}

export async function posodobiSrecanje(id: number, d: { ucitelji?: string; trajanje_min?: number; opomba?: string | null }) {
  await zagotoviModule();
  await sql`
    UPDATE srecanja SET
      ucitelji = ${d.ucitelji ?? ""},
      trajanje_min = ${d.trajanje_min ?? 60},
      opomba = ${d.opomba || null}
    WHERE id = ${id};`;
}

// Shrani celo vadbo naenkrat: učitelje, trajanje, opombo in vse kljukice
export async function shraniVadbo(d: {
  srecanje_id: number;
  ucitelji: string;
  trajanje_min: number;
  opomba: string | null;
  prisotnost: { prijava_id: number; prisoten: boolean }[];
}) {
  await zagotoviModule();
  await sql`
    UPDATE srecanja SET
      ucitelji = ${d.ucitelji || ""},
      trajanje_min = ${d.trajanje_min || 60},
      opomba = ${d.opomba || null}
    WHERE id = ${d.srecanje_id};`;

  for (const v of d.prisotnost) {
    await sql`
      INSERT INTO prisotnost (srecanje_id, prijava_id, prisoten)
      VALUES (${d.srecanje_id}, ${v.prijava_id}, ${v.prisoten})
      ON CONFLICT (srecanje_id, prijava_id) DO UPDATE SET prisoten = EXCLUDED.prisoten;`;
  }
}

export async function izbrisiSrecanje(id: number) {
  await zagotoviModule();
  await sql`DELETE FROM srecanja WHERE id = ${id};`;
}

// Otrok pride enkratno na drugo uro — dodaj ga na to srečanje kot gosta.
export async function dodajGosta(srecanje_id: number, prijava_id: number) {
  await zagotoviModule();
  await sql`
    INSERT INTO prisotnost (srecanje_id, prijava_id, prisoten, gost)
    VALUES (${srecanje_id}, ${prijava_id}, true, true)
    ON CONFLICT (srecanje_id, prijava_id) DO UPDATE SET gost = true, prisoten = true;`;
}

export async function odstraniIzSrecanja(srecanje_id: number, prijava_id: number) {
  await zagotoviModule();
  await sql`DELETE FROM prisotnost WHERE srecanje_id = ${srecanje_id} AND prijava_id = ${prijava_id};`;
}

// Trajni premik otroka v drug termin (posodobi tudi besedilo in oznako).
export async function premakniOtroka(prijava_id: number, nov_termin_id: number) {
  await zagotoviModule();
  const t = await sql`SELECT naziv, oznaka FROM termini WHERE id = ${nov_termin_id};`;
  const naziv = t.rows[0]?.naziv || null;
  const oznaka = t.rows[0]?.oznaka || null;
  await sql`
    UPDATE prijave SET termin_id = ${nov_termin_id}, termin = ${naziv}, oznaka = ${oznaka}
    WHERE id = ${prijava_id};`;
}

// Pregled vseh skupin: koliko otrok, koliko vadb, kdaj zadnja
export async function pregledSkupin() {
  await zagotoviModule();
  const r = await sql<{
    id: number;
    program_slug: string;
    naziv: string;
    lokacija: string | null;
    dan: string | null;
    ura: string | null;
    aktiven: boolean;
    datum_od: string | null;
    datum_do: string | null;
    st_otrok: number;
    st_vadb: number;
    zadnja_vadba: string | null;
  }>`
    SELECT t.id, t.program_slug, t.naziv, t.lokacija, t.dan, t.ura, t.aktiven,
           t.datum_od::text AS datum_od, t.datum_do::text AS datum_do,
           COUNT(DISTINCT p.id)::int AS st_otrok,
           COUNT(DISTINCT s.id)::int AS st_vadb,
           MAX(s.datum)::text AS zadnja_vadba
    FROM termini t
    LEFT JOIN prijave p ON p.termin_id = t.id
    LEFT JOIN srecanja s ON s.termin_id = t.id
    GROUP BY t.id, t.program_slug, t.naziv, t.lokacija, t.dan, t.ura, t.aktiven,
             t.datum_od, t.datum_do, t.vrstni_red
    ORDER BY t.program_slug, t.vrstni_red, t.id;`;
  return r.rows;
}

// Ure učiteljev po programih — evidenca čez vse vadbe skupaj
export async function ureUciteljevPodrobno(od?: string, do_?: string) {
  await zagotoviModule();
  const r = await sql<{
    ucitelji: string;
    program_slug: string;
    termin_naziv: string | null;
    trajanje_min: number;
    datum: string;
  }>`
    SELECT s.ucitelji, s.program_slug, t.naziv AS termin_naziv, s.trajanje_min, s.datum::text AS datum
    FROM srecanja s
    LEFT JOIN termini t ON t.id = s.termin_id
    WHERE s.ucitelji <> ''
      AND (${od || null}::date IS NULL OR s.datum >= ${od || null}::date)
      AND (${do_ || null}::date IS NULL OR s.datum <= ${do_ || null}::date)
    ORDER BY s.datum DESC;`;

  type Skupina = { naziv: string; srecanj: number; minut: number };
  type PoProgramu = {
    program_slug: string;
    srecanj: number;
    minut: number;
    skupine: Record<string, Skupina>;
  };
  const m: Record<string, { srecanj: number; minut: number; poProgramih: Record<string, PoProgramu> }> = {};

  for (const v of r.rows) {
    for (const ime of v.ucitelji.split(";").map((x) => x.trim()).filter(Boolean)) {
      if (!m[ime]) m[ime] = { srecanj: 0, minut: 0, poProgramih: {} };
      m[ime].srecanj += 1;
      m[ime].minut += v.trajanje_min || 0;

      const pp = (m[ime].poProgramih[v.program_slug] ??= {
        program_slug: v.program_slug,
        srecanj: 0,
        minut: 0,
        skupine: {},
      });
      pp.srecanj += 1;
      pp.minut += v.trajanje_min || 0;

      const kljuc = v.termin_naziv || "Brez skupine";
      const sk = (pp.skupine[kljuc] ??= { naziv: kljuc, srecanj: 0, minut: 0 });
      sk.srecanj += 1;
      sk.minut += v.trajanje_min || 0;
    }
  }

  return Object.entries(m)
    .map(([ime, v]) => ({
      ime,
      srecanj: v.srecanj,
      minut: v.minut,
      ure: +(v.minut / 60).toFixed(2),
      poProgramih: Object.values(v.poProgramih)
        .map((p) => ({
          program_slug: p.program_slug,
          srecanj: p.srecanj,
          minut: p.minut,
          ure: +(p.minut / 60).toFixed(2),
          skupine: Object.values(p.skupine)
            .map((x) => ({ ...x, ure: +(x.minut / 60).toFixed(2) }))
            .sort((a, b) => b.minut - a.minut),
        }))
        .sort((a, b) => b.minut - a.minut),
    }))
    .sort((a, b) => b.minut - a.minut);
}

// ---------- ZAČETNA TABLA ----------

export async function pregledTable() {
  await zagotoviModule();

  // Vadbe danes.
  // Termin šteje za današnji, če je datum znotraj njegovega obdobja IN velja eno od:
  //   a) vpisan je dan v tednu, ki se ujema z današnjim (tedenske vadbe skozi sezono),
  //   b) dneva v tednu ni, ima pa obdobje od–do (strnjeni tečaji, vsak dan v tednu tečaja).
  const danes = await sql<{
    id: number;
    naziv: string;
    program_slug: string;
    lokacija: string | null;
    ura: string | null;
    st_otrok: number;
    vpisano: boolean;
  }>`
    SELECT t.id, t.naziv, t.program_slug, t.lokacija, t.ura,
           COUNT(DISTINCT p.id)::int AS st_otrok,
           EXISTS (SELECT 1 FROM srecanja s WHERE s.termin_id = t.id AND s.datum = CURRENT_DATE) AS vpisano
    FROM termini t
    LEFT JOIN prijave p ON p.termin_id = t.id
    WHERE t.aktiven = true
      AND (t.datum_od IS NULL OR CURRENT_DATE >= t.datum_od)
      AND (t.datum_do IS NULL OR CURRENT_DATE <= t.datum_do)
      AND (
        (t.dan IS NOT NULL AND trim(lower(t.dan)) = lower(
          (ARRAY['Ponedeljek','Torek','Sreda','Četrtek','Petek','Sobota','Nedelja'])[EXTRACT(ISODOW FROM CURRENT_DATE)::int]))
        OR (t.dan IS NULL AND t.datum_od IS NOT NULL AND t.datum_do IS NOT NULL)
      )
    GROUP BY t.id, t.naziv, t.program_slug, t.lokacija, t.ura, t.vrstni_red
    ORDER BY t.ura NULLS LAST, t.vrstni_red, t.id;`;

  // Kaj pride v naslednjih 14 dneh (po istih pravilih)
  const prihodnje = await sql<{
    datum: string;
    id: number;
    naziv: string;
    program_slug: string;
    ura: string | null;
    st_otrok: number;
  }>`
    WITH dnevi AS (
      SELECT generate_series(CURRENT_DATE + 1, CURRENT_DATE + 14, interval '1 day')::date AS d
    )
    SELECT d.d::text AS datum, t.id, t.naziv, t.program_slug, t.ura,
           COUNT(DISTINCT p.id)::int AS st_otrok
    FROM dnevi d
    JOIN termini t ON t.aktiven = true
      AND (t.datum_od IS NULL OR d.d >= t.datum_od)
      AND (t.datum_do IS NULL OR d.d <= t.datum_do)
      AND (
        (t.dan IS NOT NULL AND trim(lower(t.dan)) = lower(
          (ARRAY['Ponedeljek','Torek','Sreda','Četrtek','Petek','Sobota','Nedelja'])[EXTRACT(ISODOW FROM d.d)::int]))
        OR (t.dan IS NULL AND t.datum_od IS NOT NULL AND t.datum_do IS NOT NULL)
      )
    LEFT JOIN prijave p ON p.termin_id = t.id
    GROUP BY d.d, t.id, t.naziv, t.program_slug, t.ura, t.vrstni_red
    ORDER BY d.d, t.ura NULLS LAST, t.vrstni_red
    LIMIT 12;`;

  // Otroci, razporejeni v skupine
  const razporejeni = await sql<{ st: number }>`
    SELECT COUNT(*)::int AS st FROM prijave WHERE termin_id IS NOT NULL;`;

  // Neplačano: mesečni in enkratni programi skupaj
  const dolg = await sql<{ dolg: number; dolznikov: number }>`
    WITH vrstice AS (
      SELECT p.id AS prijava_id,
             CASE WHEN pl.placano THEN 0
                  ELSE COALESCE(pl.znesek, pn.privzeti_znesek, t.cena, 0) END AS znesek,
             COALESCE(pl.placano, false) AS placano
      FROM placila_nastavitve pn
      JOIN prijave p ON p.program = pn.program_slug
      CROSS JOIN LATERAL generate_series(
        to_date(pn.mesec_od || '-01', 'YYYY-MM-DD'),
        to_date(pn.mesec_do || '-01', 'YYYY-MM-DD'),
        interval '1 month') AS gs
      LEFT JOIN placila pl ON pl.prijava_id = p.id AND pl.mesec = to_char(gs, 'YYYY-MM')
      LEFT JOIN termini t ON t.id = p.termin_id
      WHERE pn.nacin = 'mesecno'

      UNION ALL

      SELECT p.id AS prijava_id,
             CASE WHEN pl.placano THEN 0
                  ELSE COALESCE(pl.znesek, pn.privzeti_znesek, t.cena, 0) END AS znesek,
             COALESCE(pl.placano, false) AS placano
      FROM placila_nastavitve pn
      JOIN prijave p ON p.program = pn.program_slug
      LEFT JOIN placila pl ON pl.prijava_id = p.id AND pl.mesec = 'enkratno'
      LEFT JOIN termini t ON t.id = p.termin_id
      WHERE pn.nacin = 'enkratno'
    )
    SELECT COALESCE(SUM(znesek), 0)::float AS dolg,
           COUNT(DISTINCT prijava_id) FILTER (WHERE NOT placano)::int AS dolznikov
    FROM vrstice;`;

  // Skupine z zasedenostjo in deležem prisotnosti
  const skupine = await sql<{
    id: number;
    naziv: string;
    program_slug: string;
    st_otrok: number;
    st_vadb: number;
    zadnja_vadba: string | null;
    odstotek: number | null;
  }>`
    WITH otroci AS (
      SELECT termin_id, COUNT(*)::int AS st FROM prijave WHERE termin_id IS NOT NULL GROUP BY termin_id
    ),
    vadbe AS (
      SELECT termin_id, COUNT(*)::int AS st, MAX(datum)::text AS zadnja FROM srecanja GROUP BY termin_id
    ),
    prisot AS (
      SELECT s.termin_id,
             COUNT(pr.id)::int AS zapisov,
             COUNT(pr.id) FILTER (WHERE pr.prisoten)::int AS prisotnih
      FROM srecanja s JOIN prisotnost pr ON pr.srecanje_id = s.id
      GROUP BY s.termin_id
    )
    SELECT t.id, t.naziv, t.program_slug,
           COALESCE(o.st, 0) AS st_otrok,
           COALESCE(v.st, 0) AS st_vadb,
           v.zadnja AS zadnja_vadba,
           CASE WHEN COALESCE(pr.zapisov, 0) > 0
                THEN ROUND(pr.prisotnih * 100.0 / pr.zapisov)::int
                ELSE NULL END AS odstotek
    FROM termini t
    LEFT JOIN otroci o ON o.termin_id = t.id
    LEFT JOIN vadbe v ON v.termin_id = t.id
    LEFT JOIN prisot pr ON pr.termin_id = t.id
    WHERE COALESCE(o.st, 0) > 0
      AND t.aktiven = true
      AND (t.datum_do IS NULL OR t.datum_do >= CURRENT_DATE)
    ORDER BY t.program_slug, t.vrstni_red, t.id;`;

  // Ure učiteljev v tekočem mesecu
  const prvi = new Date();
  const od = `${prvi.getFullYear()}-${String(prvi.getMonth() + 1).padStart(2, "0")}-01`;
  const ure = await ureUciteljev(undefined, od, undefined);

  return {
    danes: danes.rows,
    prihodnje: prihodnje.rows,
    razporejeni: razporejeni.rows[0]?.st ?? 0,
    dolg: dolg.rows[0]?.dolg ?? 0,
    dolznikov: dolg.rows[0]?.dolznikov ?? 0,
    skupine: skupine.rows,
    ure,
  };
}

// Povzetek prisotnosti po otroku za en termin
// mesec: "YYYY-MM" -> šteje samo vadbe v tem mesecu (za obračun plačil)
export async function povzetekPrisotnosti(termin_id: number, mesec?: string) {
  const od = mesec && /^\d{4}-\d{2}$/.test(mesec) ? `${mesec}-01` : null;
  await zagotoviModule();
  const r = await sql<{
    prijava_id: number;
    otrok_ime: string;
    otrok_priimek: string;
    skupaj: number;
    prisoten: number;
  }>`
    SELECT p.id AS prijava_id, p.otrok_ime, p.otrok_priimek,
           p.starsi_ime, p.starsi_priimek, p.email, p.telefon,
           COUNT(s.id)::int AS skupaj,
           COUNT(s.id) FILTER (WHERE pr.prisoten)::int AS prisoten
    FROM prijave p
    LEFT JOIN prisotnost pr ON pr.prijava_id = p.id
    LEFT JOIN srecanja s ON s.id = pr.srecanje_id AND s.termin_id = ${termin_id}
      AND (${od}::date IS NULL OR (s.datum >= ${od}::date AND s.datum < (${od}::date + INTERVAL '1 month')))
    WHERE p.termin_id = ${termin_id}
    GROUP BY p.id, p.otrok_ime, p.otrok_priimek, p.starsi_ime, p.starsi_priimek, p.email, p.telefon, p.status
    -- izpisani samo, če so v izbranem obdobju še prišli na kakšno vadbo
    HAVING COALESCE(p.status, '') <> 'preklicano' OR COUNT(s.id) > 0
    ORDER BY p.otrok_priimek, p.otrok_ime;`;
  return r.rows;
}

// Ure po učiteljih — za obračun
export async function ureUciteljev(program_slug?: string, od?: string, do_?: string) {
  await zagotoviModule();
  const r = await sql<{ ucitelji: string; trajanje_min: number; datum: string; program_slug: string }>`
    SELECT ucitelji, trajanje_min, datum, program_slug FROM srecanja
    WHERE (${program_slug || null}::text IS NULL OR program_slug = ${program_slug || null})
      AND (${od || null}::date IS NULL OR datum >= ${od || null}::date)
      AND (${do_ || null}::date IS NULL OR datum <= ${do_ || null}::date)
    ORDER BY datum;`;
  const skupno: Record<string, { srecanj: number; minut: number }> = {};
  for (const s of r.rows) {
    for (const ime of (s.ucitelji || "").split(";").map((x) => x.trim()).filter(Boolean)) {
      if (!skupno[ime]) skupno[ime] = { srecanj: 0, minut: 0 };
      skupno[ime].srecanj += 1;
      skupno[ime].minut += s.trajanje_min || 0;
    }
  }
  return Object.entries(skupno)
    .map(([ime, v]) => ({ ime, srecanj: v.srecanj, minut: v.minut, ure: +(v.minut / 60).toFixed(2) }))
    .sort((a, b) => b.minut - a.minut);
}

// ---------- PLAČILA ----------

export async function pridobiNastavitvePlacil(program_slug: string) {
  await zagotoviModule();
  const r = await sql<{
    program_slug: string;
    mesec_od: string;
    mesec_do: string;
    privzeti_znesek: string | null;
    nacin: string;
  }>`SELECT * FROM placila_nastavitve WHERE program_slug = ${program_slug};`;
  return r.rows[0] || null;
}

export async function shraniNastavitvePlacil(d: {
  program_slug: string;
  mesec_od: string;
  mesec_do: string;
  privzeti_znesek: number | null;
  nacin?: string;
}) {
  await zagotoviModule();
  await sql`
    INSERT INTO placila_nastavitve (program_slug, mesec_od, mesec_do, privzeti_znesek, nacin)
    VALUES (${d.program_slug}, ${d.mesec_od}, ${d.mesec_do}, ${d.privzeti_znesek}, ${d.nacin || "mesecno"})
    ON CONFLICT (program_slug) DO UPDATE SET
      mesec_od = EXCLUDED.mesec_od,
      mesec_do = EXCLUDED.mesec_do,
      privzeti_znesek = EXCLUDED.privzeti_znesek,
      nacin = EXCLUDED.nacin;`;
}

export async function pridobiPlacila(program_slug: string, termin_id?: number) {
  await zagotoviModule();
  const r = await sql<Placilo & { otrok_ime: string; otrok_priimek: string; termin_id: number | null }>`
    SELECT p.id AS prijava_id, pl.mesec, pl.placano, pl.znesek, pl.datum, pl.opomba,
           p.otrok_ime, p.otrok_priimek, p.termin_id,
           p.starsi_ime, p.starsi_priimek, p.email, p.telefon
    FROM prijave p
    LEFT JOIN placila pl ON pl.prijava_id = p.id
    WHERE p.program = ${program_slug}
      AND (${termin_id ?? null}::int IS NULL OR p.termin_id = ${termin_id ?? null})
      -- izpisani samo, če imajo vpisano kakšno plačilo
      AND (COALESCE(p.status, '') <> 'preklicano' OR pl.mesec IS NOT NULL)
    ORDER BY p.otrok_priimek, p.otrok_ime;`;
  return r.rows;
}

export async function nastaviPlacilo(d: {
  prijava_id: number;
  mesec: string;
  placano: boolean;
  znesek: number | null;
  datum: string | null;
  opomba: string | null;
}) {
  await zagotoviModule();
  await sql`
    INSERT INTO placila (prijava_id, mesec, placano, znesek, datum, opomba, posodobljeno)
    VALUES (${d.prijava_id}, ${d.mesec}, ${d.placano}, ${d.znesek}, ${d.datum}, ${d.opomba}, now())
    ON CONFLICT (prijava_id, mesec) DO UPDATE SET
      placano = EXCLUDED.placano,
      znesek = EXCLUDED.znesek,
      datum = EXCLUDED.datum,
      opomba = EXCLUDED.opomba,
      posodobljeno = now();`;
}

// ---------- IZPLAČILA UČITELJEM ----------

export type IzplaciloUcitelja = {
  ime: string;
  mesec: string;
  izplacano: boolean;
  znesek: string | null;
  datum: string | null;
  opomba: string | null;
};

// Ure po učiteljih in mesecih v obdobju + kljukice izplačil
export async function izplacilaUciteljev(mesec_od: string, mesec_do: string) {
  await zagotoviModule();
  const od = `${mesec_od}-01`;
  const [l, m] = mesec_do.split("-").map(Number);
  const zadnji = new Date(Date.UTC(l, m, 0)).toISOString().slice(0, 10);

  const r = await sql<{ ucitelji: string; mesec: string; trajanje_min: number }>`
    SELECT ucitelji, to_char(datum, 'YYYY-MM') AS mesec, trajanje_min
    FROM srecanja
    WHERE ucitelji <> '' AND datum >= ${od}::date AND datum <= ${zadnji}::date;`;

  const ure: Record<string, Record<string, { srecanj: number; minut: number }>> = {};
  for (const v of r.rows) {
    for (const ime of v.ucitelji.split(";").map((x) => x.trim()).filter(Boolean)) {
      const c = ((ure[ime] ??= {})[v.mesec] ??= { srecanj: 0, minut: 0 });
      c.srecanj += 1;
      c.minut += v.trajanje_min || 0;
    }
  }

  const iz = await sql<IzplaciloUcitelja>`
    SELECT ime, mesec, izplacano, znesek, datum::text AS datum, opomba
    FROM izplacila_uciteljev
    WHERE mesec >= ${mesec_od} AND mesec <= ${mesec_do};`;

  return { ure, izplacila: iz.rows };
}

export async function nastaviIzplacilo(d: {
  ime: string;
  mesec: string;
  izplacano: boolean;
  znesek: number | null;
  datum: string | null;
  opomba: string | null;
}) {
  await zagotoviModule();
  await sql`
    INSERT INTO izplacila_uciteljev (ime, mesec, izplacano, znesek, datum, opomba, posodobljeno)
    VALUES (${d.ime}, ${d.mesec}, ${d.izplacano}, ${d.znesek}, ${d.datum}, ${d.opomba}, now())
    ON CONFLICT (ime, mesec) DO UPDATE SET
      izplacano = EXCLUDED.izplacano,
      znesek = EXCLUDED.znesek,
      datum = EXCLUDED.datum,
      opomba = EXCLUDED.opomba,
      posodobljeno = now();`;
}

// ---------- EMAIL PREDLOGE ----------

export async function pridobiPredloge() {
  await zagotoviModule();
  const r = await sql<EmailPredloga>`SELECT * FROM email_predloge ORDER BY ustvarjeno DESC;`;
  return r.rows;
}

export async function shraniPredlogo(d: {
  id?: number;
  naziv: string;
  zadeva: string;
  naslov: string | null;
  vsebina: string;
  bloki: string | null;
}) {
  await zagotoviModule();
  if (d.id) {
    await sql`
      UPDATE email_predloge SET naziv = ${d.naziv}, zadeva = ${d.zadeva},
        naslov = ${d.naslov}, vsebina = ${d.vsebina}, bloki = ${d.bloki} WHERE id = ${d.id};`;
    return d.id;
  }
  const r = await sql<{ id: number }>`
    INSERT INTO email_predloge (naziv, zadeva, naslov, vsebina, bloki)
    VALUES (${d.naziv}, ${d.zadeva}, ${d.naslov}, ${d.vsebina}, ${d.bloki}) RETURNING id;`;
  return r.rows[0].id;
}

export async function izbrisiPredlogo(id: number) {
  await zagotoviModule();
  await sql`DELETE FROM email_predloge WHERE id = ${id};`;
}

// ---------- NALOŽENE DATOTEKE ----------

export type Datoteka = {
  id: number;
  ime: string;
  tip: string;
  velikost: number;
  ustvarjeno: string;
};

export async function pridobiDatoteke() {
  await zagotoviModule();
  const r = await sql<Datoteka>`
    SELECT id, ime, tip, velikost, ustvarjeno::text
    FROM datoteke ORDER BY ustvarjeno DESC LIMIT 200;`;
  return r.rows;
}

export async function velikostDatotek() {
  await zagotoviModule();
  const r = await sql<{ skupaj: number; stevilo: number }>`
    SELECT COALESCE(SUM(velikost), 0)::bigint AS skupaj, COUNT(*)::int AS stevilo FROM datoteke;`;
  return { skupaj: Number(r.rows[0]?.skupaj ?? 0), stevilo: r.rows[0]?.stevilo ?? 0 };
}

export async function shraniDatoteko(d: { ime: string; tip: string; vsebina: Buffer }) {
  await zagotoviModule();
  const hex = "\\x" + d.vsebina.toString("hex");
  const r = await sql<{ id: number }>`
    INSERT INTO datoteke (ime, tip, velikost, vsebina)
    VALUES (${d.ime}, ${d.tip}, ${d.vsebina.length}, ${hex}::bytea)
    RETURNING id;`;
  return r.rows[0].id;
}

export async function pridobiDatoteko(id: number) {
  await zagotoviModule();
  const r = await sql<{ ime: string; tip: string; vsebina: Buffer }>`
    SELECT ime, tip, vsebina FROM datoteke WHERE id = ${id};`;
  return r.rows[0] || null;
}

export async function izbrisiDatoteko(id: number) {
  await zagotoviModule();
  await sql`DELETE FROM datoteke WHERE id = ${id};`;
}

// ---------- OZNAKE IZ TERMINOV ----------

// Ob prijavi vrne oznake, ki jih dobi starš: program + oznaka termina.
export async function oznakeZaPrijavo(program_slug: string, termin_id?: number | null) {
  await zagotoviModule();
  const oznake = [program_slug];
  if (termin_id) {
    const r = await sql<{ oznaka: string | null }>`SELECT oznaka FROM termini WHERE id = ${termin_id};`;
    const o = r.rows[0]?.oznaka?.trim();
    if (o) oznake.push(o);
  }
  return oznake.join(";");
}

// Enkraten popravek za nazaj: prijavam brez termin_id poišče termin po besedilu
// in kontaktom dopiše manjkajočo oznako termina.
export async function popraviOznakeZaNazaj(program_slug: string) {
  await zagotoviModule();

  // 1) Poveži prijave s termini po nazivu (prijava.termin vsebuje naziv termina).
  await sql`
    UPDATE prijave p SET termin_id = t.id
    FROM termini t
    WHERE p.termin_id IS NULL
      AND p.program = ${program_slug}
      AND t.program_slug = ${program_slug}
      AND p.termin IS NOT NULL
      AND (p.termin = t.naziv OR p.termin LIKE t.naziv || ' (%');`;

  // 2) Zapiši oznako na prijavo.
  await sql`
    UPDATE prijave p SET oznaka = t.oznaka
    FROM termini t
    WHERE p.termin_id = t.id AND t.oznaka IS NOT NULL AND t.oznaka <> ''
      AND p.program = ${program_slug};`;

  // 3) Dopiši oznako kontaktu (brez podvajanja).
  const r = await sql<{ st: number }>`
    WITH posodobljeni AS (
      UPDATE kontakti k SET oznake = CASE
        WHEN k.oznake = '' THEN p.oznaka
        WHEN position(p.oznaka in k.oznake) > 0 THEN k.oznake
        ELSE k.oznake || ';' || p.oznaka END
      FROM prijave p
      WHERE lower(k.email) = lower(p.email)
        AND p.program = ${program_slug}
        AND p.oznaka IS NOT NULL AND p.oznaka <> ''
      RETURNING k.id
    )
    SELECT COUNT(*)::int AS st FROM posodobljeni;`;
  return r.rows[0]?.st ?? 0;
}


// ---------- SKUPINE (razdelitev otrok programa v skupine / ekipe) ----------
// Skupina je termin programa. Nove skupine, ki jih naredi Zoja, so skrite s prijavnice
// in javne strani (aktiven = false, na_strani = false) — služijo samo za vodenje.

export async function skupinePrograma(program_slug: string) {
  await zagotoviModule();
  const skupine = await sql`
    SELECT t.id, t.naziv, t.ucitelj, t.dan, t.ura, t.lokacija, t.aktiven, t.na_strani,
           t.datum_do::text AS datum_do,
           COUNT(DISTINCT p.id) FILTER (WHERE COALESCE(p.status,'') <> 'preklicano')::int AS st_otrok,
           COUNT(DISTINCT s.id)::int AS st_vadb
    FROM termini t
    LEFT JOIN prijave p ON p.termin_id = t.id
    LEFT JOIN srecanja s ON s.termin_id = t.id
    WHERE t.program_slug = ${program_slug}
    GROUP BY t.id
    ORDER BY t.vrstni_red, t.id;`;
  const otroci = await sql`
    SELECT p.id, p.otrok_ime, p.otrok_priimek, p.otrok_rojstvo::text AS otrok_rojstvo,
           p.otrok_znanje, p.termin_id, p.status, p.dodatno
    FROM prijave p
    WHERE p.program = ${program_slug} AND COALESCE(p.status,'') <> 'preklicano'
    ORDER BY p.otrok_priimek, p.otrok_ime;`;
  return { skupine: skupine.rows, otroci: otroci.rows };
}

export async function ustvariSkupino(d: {
  program_slug: string; naziv: string; ucitelj?: string | null; dan?: string | null; ura?: string | null; lokacija?: string | null;
}) {
  await zagotoviModule();
  const red = await sql`SELECT COALESCE(MAX(vrstni_red), 0)::int + 1 AS r FROM termini WHERE program_slug = ${d.program_slug};`;
  const r = await sql`
    INSERT INTO termini (program_slug, naziv, ucitelj, dan, ura, lokacija, status, aktiven, na_strani, vrstni_red)
    VALUES (${d.program_slug}, ${d.naziv}, ${d.ucitelj || null}, ${d.dan || null}, ${d.ura || null}, ${d.lokacija || null},
            'odprt', false, false, ${red.rows[0].r})
    RETURNING id;`;
  return r.rows[0].id as number;
}

export async function urediSkupino(id: number, d: { naziv: string; ucitelj?: string | null; dan?: string | null; ura?: string | null; lokacija?: string | null }) {
  await zagotoviModule();
  await sql`
    UPDATE termini SET naziv = ${d.naziv}, ucitelj = ${d.ucitelj || null}, dan = ${d.dan || null},
      ura = ${d.ura || null}, lokacija = ${d.lokacija || null}
    WHERE id = ${id};`;
  // Otroci v skupini dobijo novo ime skupine
  await sql`UPDATE prijave SET termin = ${d.naziv} WHERE termin_id = ${id};`;
}

// Izbriše skupino samo, če nima vadb; otroci gredo nazaj med "brez skupine".
export async function izbrisiSkupino(id: number) {
  await zagotoviModule();
  const v = await sql`SELECT COUNT(*)::int AS c FROM srecanja WHERE termin_id = ${id};`;
  if (v.rows[0].c > 0) throw new Error("Skupina že ima vpisane vadbe, zato je ni mogoče izbrisati.");
  await sql`UPDATE prijave SET termin_id = NULL, termin = NULL WHERE termin_id = ${id};`;
  await sql`DELETE FROM termini WHERE id = ${id};`;
}

// Premakne več otrok naenkrat v skupino (ali med "brez skupine", če je termin_id null).
export async function premakniVecOtrok(ids: number[], termin_id: number | null) {
  await zagotoviModule();
  for (const id of ids) {
    if (termin_id) await premakniOtroka(id, termin_id);
    else await sql`UPDATE prijave SET termin_id = NULL, termin = NULL, oznaka = NULL WHERE id = ${id};`;
  }
}
