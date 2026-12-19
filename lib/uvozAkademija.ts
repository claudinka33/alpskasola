// lib/uvozAkademija.ts — enkraten uvoz ekip Smučarske akademije 2026/27
// (Zojin seznam »SEZNAM OTROK AKADEMIJA 2026_2027«, 17. 12. 2026).
// Ustvari skupine z imeni trenerjev in otroke kot potrjene prijave (ime, letnik).
// Zažene se samo enkrat; obstoječih skupin in otrok z istim imenom ne podvaja.
// Mariborčani po dogovoru z Zojo niso vključeni.

import { sql } from "@vercel/postgres";
import { zagotoviModule } from "./moduli";

const KLJUC = "akademija-2026-27-v1";
const PROGRAM = "smucarska-akademija";

const SKUPINE: [string, string[]][] = [
  ["Demo pedagoška", ["Luka Samec", "Martin Horjak"]],
  ["Demo race", ["Miha Kovač", "Jan Lujanac"]],
  ["U8+", ["Tara Mrzdovnik"]],
  ["Cicibani U8", ["Ajda Pižorn", "Taja Bombač"]],
  ["Cicibani U6", ["Rok Novak"]],
  ["Cicibani demo", ["Rok Klinc", "Marko Špes", "Aljaž Mavrič"]]
];

// [ime, priimek, letnik, skupina]
const OTROCI: [string, string, number, string][] = [
  ["Luka", "Matavž", 2009, "Demo pedagoška"],
  ["Julijan", "Vezjak", 2009, "Demo pedagoška"],
  ["Doroteja", "Kotnik", 2009, "Demo pedagoška"],
  ["Črt", "Korenjak", 2010, "Demo pedagoška"],
  ["Miha", "Vodeb Ravnjak", 2010, "Demo pedagoška"],
  ["Ema", "Gačnikar", 2010, "Demo pedagoška"],
  ["Manja", "Vodeb", 2010, "Demo pedagoška"],
  ["Jonas", "Vengušt", 2010, "Demo pedagoška"],
  ["Tim", "Lujanac", 2010, "Demo pedagoška"],
  ["Vita", "Vidmar", 2011, "Demo race"],
  ["Mila", "Kuder", 2011, "Demo race"],
  ["Lina", "Pirš", 2011, "Demo race"],
  ["Zal", "Šiftar", 2011, "Demo race"],
  ["Lan", "Jerič", 2011, "Demo race"],
  ["Val", "Očko", 2011, "Demo race"],
  ["Lia", "Hrastnik", 2011, "Demo race"],
  ["Nik", "Novak", 2011, "Demo race"],
  ["Asi", "Konušek", 2012, "Demo race"],
  ["Sara", "Šipek", 2012, "Demo race"],
  ["Glorija", "Banovič Paik", 2013, "Demo race"],
  ["Anže", "Polajžar", 2013, "Demo race"],
  ["Neža", "Zupan", 2013, "Demo race"],
  ["Jernej", "Virant", 2012, "Demo race"],
  ["Ajda", "Pirš", 2012, "Demo race"],
  ["Manca", "Samec", 2017, "U8+"],
  ["Ema", "Virant", 2017, "U8+"],
  ["Alexs", "Spevan", 2018, "U8+"],
  ["Ota", "Lašič", 2018, "U8+"],
  ["Jakob", "Cugmas", 2017, "U8+"],
  ["Iva", "Juhart", 2018, "U8+"],
  ["Urh", "Jodeh", 2019, "U8+"],
  ["Tereza", "Rutar", 2019, "U8+"],
  ["Maša", "Oblak", 2020, "Cicibani U8"],
  ["Urh", "Novak", 2019, "Cicibani U8"],
  ["Timotej", "Kotnik", 2018, "Cicibani U8"],
  ["Emanuel", "Kotnik", 2018, "Cicibani U8"],
  ["Lun", "Šifta Rezar", 2018, "Cicibani U8"],
  ["Filip", "Pušnik", 2020, "Cicibani U8"],
  ["Jure", "Hren", 2019, "Cicibani U8"],
  ["Sofija", "Korent", 2020, "Cicibani U8"],
  ["Filip", "Štefek", 2020, "Cicibani U8"],
  ["Vid", "Svarun Pižorn", 2018, "Cicibani U8"],
  ["Anja", "Soklič", 2019, "Cicibani U8"],
  ["An", "Šiftar Rezar", 2020, "Cicibani U6"],
  ["Fran", "Juhart", 2021, "Cicibani U6"],
  ["Alja", "Ribič", 2021, "Cicibani U6"],
  ["Mila", "Polajžar", 2021, "Cicibani U6"],
  ["Tit", "Komplet", 2021, "Cicibani U6"],
  ["Alina", "Ferlin", 2020, "Cicibani U6"],
  ["Lan", "Ferlin", 2022, "Cicibani U6"],
  ["Matija", "Pučnik", 2020, "Cicibani U6"],
  ["Jon", "Matjaž", 2016, "Cicibani demo"],
  ["Gašper", "Jodah", 2016, "Cicibani demo"],
  ["Nej", "Novak", 2016, "Cicibani demo"],
  ["Ivana", "Pristovnik", 2016, "Cicibani demo"],
  ["Julija", "Gačnikar", 2015, "Cicibani demo"],
  ["Ema", "Sovič", 2014, "Cicibani demo"],
  ["Tinkara", "Pučnik", 2015, "Cicibani demo"],
  ["Nikolina", "Hrastnik", 2015, "Cicibani demo"],
  ["Živa", "Macuh", 2015, "Cicibani demo"],
  ["Manca", "Markanovič", 2015, "Cicibani demo"],
  ["Viktorija", "Kotnik", 2015, "Cicibani demo"],
  ["Bine", "Jodah", 2014, "Cicibani demo"],
  ["Paula", "Rutar", 2015, "Cicibani demo"],
  ["Mija", "Gačnikar", 2013, "Cicibani demo"],
  ["Izza", "Roudi", 2012, "Cicibani demo"],
  ["Jurij", "Sovič", 2013, "Cicibani demo"],
  ["Ema", "Simrajh", 2013, "Cicibani demo"],
  ["Tajda", "Razboršek", 2013, "Cicibani demo"],
  ["Vita", "Očko", 2013, "Cicibani demo"],
  ["Danai", "Kolar", 2016, "Cicibani demo"],
  ["Mila", "Širca", 2016, "Cicibani demo"]
];

let preverjeno = false;

export async function uvoziAkademijo() {
  if (preverjeno) return;
  // Samo na pravi strani (ne v predogledih), da se podatki ne zapišejo ob ogledu predogleda
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return;
  // V tem zagonu strežnika samo en poskus (tudi če ne uspe, ne upočasnjuje vsakega odprtja)
  preverjeno = true;
  try {
    await uvozi();
  } catch (e) {
    console.error("Uvoz akademije ni uspel:", e);
  }
}

async function uvozi() {
  await sql`CREATE TABLE IF NOT EXISTS vsebina_seed (kljuc TEXT PRIMARY KEY, ustvarjeno TIMESTAMPTZ NOT NULL DEFAULT now());`;
  const ze = await sql`SELECT 1 FROM vsebina_seed WHERE kljuc = ${KLJUC};`;
  if (ze.rows.length) return;
  await zagotoviModule();

  // Skupine (ekipe) — skrite skupine programa, kot jih dela Zoja v »Skupine in učitelji«
  const idSkupine: Record<string, number> = {};
  let red = 0;
  for (const [naziv, trenerji] of SKUPINE) {
    red++;
    const obstaja = await sql<{ id: number }>`
      SELECT id FROM termini WHERE program_slug = ${PROGRAM} AND lower(naziv) = lower(${naziv}) LIMIT 1;`;
    if (obstaja.rows[0]) {
      idSkupine[naziv] = obstaja.rows[0].id;
      continue;
    }
    const r = await sql<{ id: number }>`
      INSERT INTO termini (program_slug, naziv, ucitelj, status, aktiven, na_strani, vrstni_red)
      VALUES (${PROGRAM}, ${naziv}, ${trenerji.join(";")}, 'odprt', false, false, ${100 + red})
      RETURNING id;`;
    idSkupine[naziv] = r.rows[0].id;
  }

  // Otroci — potrjene prijave brez kontaktov staršev (Zoja jih dopolni pri Uredi)
  for (const [ime, priimek, letnik, skupina] of OTROCI) {
    const ze = await sql`
      SELECT 1 FROM prijave
      WHERE program = ${PROGRAM} AND lower(otrok_ime) = lower(${ime}) AND lower(otrok_priimek) = lower(${priimek})
      LIMIT 1;`;
    if (ze.rows.length) continue;
    const dodatno = JSON.stringify({ Letnik: String(letnik) });
    const opomba = "Uvoženo iz seznama Akademija 2026/27 — dopolni kontakt staršev in datum rojstva.";
    try {
      await sql`
        INSERT INTO prijave (program, otrok_ime, otrok_priimek, otrok_rojstvo, starsi_ime, starsi_priimek, email, telefon,
                             termin, termin_id, status, dodatno, opomba_interna)
        VALUES (${PROGRAM}, ${ime}, ${priimek}, NULL, '', '', '', '',
                ${skupina}, ${idSkupine[skupina]}, 'potrjeno', ${dodatno}::jsonb, ${opomba});`;
    } catch {
      // Če datum rojstva ne sme biti prazen, vpišemo 1. 1. letnika (ostane opomba, da ni pravi)
      await sql`
        INSERT INTO prijave (program, otrok_ime, otrok_priimek, otrok_rojstvo, starsi_ime, starsi_priimek, email, telefon,
                             termin, termin_id, status, dodatno, opomba_interna)
        VALUES (${PROGRAM}, ${ime}, ${priimek}, ${`${letnik}-01-01`}, '', '', '', '',
                ${skupina}, ${idSkupine[skupina]}, 'potrjeno', ${dodatno}::jsonb, ${opomba});`;
    }
  }

  await sql`INSERT INTO vsebina_seed (kljuc) VALUES (${KLJUC}) ON CONFLICT DO NOTHING;`;
}
