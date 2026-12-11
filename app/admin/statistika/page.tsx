import { redirect } from "next/navigation";
import Link from "next/link";
import { sql } from "@vercel/postgres";
import { pridobiAdminaSPravicami } from "@/lib/auth";
import { imaPravico } from "@/lib/pravice";
import { tabeleStatistike } from "@/lib/statistika";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const revalidate = 0;

// Strani programov — obisk ene od njih štejemo kot »pogledal program«
const PROGRAMI = [
  "/sola-smucanja", "/tecaj-bordanja", "/mini-alpska-sola", "/smucarska-akademija", "/ski-racing-team",
  "/plavalni-tecaj", "/sola-rolanja", "/sportna-abeceda", "/praznovanje-rojstnega-dne", "/izposoja-opreme", "/servis",
];

const DISC: Record<string, string> = { ski: "Smučanje", board: "Bordanje" };
const PROGA: Record<string, string> = {
  sl: "Slalom", gs: "Veleslalom", sg: "Super-G", dh: "Smuk", kombi: "Kombinacija", park: "Freestyle park", free: "Prosta vožnja",
};
const NAPRAVA: Record<string, string> = { telefon: "📱 Telefon", racunalnik: "💻 Računalnik", tablica: "📟 Tablica" };

const st = (n: number) => n.toLocaleString("sl-SI");
const pct = (a: number, b: number) => (b ? ((a / b) * 100).toLocaleString("sl-SI", { maximumFractionDigits: 1 }) + " %" : "–");
const casF = (v: number) => {
  const m = Math.floor(v / 60), s = v - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
};

function dnevi(od: Date, n: number) {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(od);
    d.setDate(d.getDate() + i);
    out.push(d.toLocaleDateString("sv-SE"));
  }
  return out;
}

async function q<T = any>(p: Promise<{ rows: T[] }>): Promise<T[]> {
  try { return (await p).rows; } catch (e) { console.error(e); return []; }
}

export default async function StatistikaPage({ searchParams }: { searchParams: { z?: string; d?: string } }) {
  const admin = await pridobiAdminaSPravicami();
  if (!admin) redirect("/admin/login");
  if (!imaPravico(admin, "statistika")) redirect("/admin");

  const z = searchParams.z === "igra" ? "igra" : "splet";
  const nDni = searchParams.d === "danes" ? 1 : [7, 30, 90, 365].includes(Number(searchParams.d)) ? Number(searchParams.d) : 30;
  await tabeleStatistike();

  const danes = new Date(new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Ljubljana" }) + "T00:00:00");
  const od = new Date(danes);
  od.setDate(od.getDate() - (nDni - 1));
  const odNiz = od.toLocaleDateString("sv-SE");
  const vsiDnevi = dnevi(od, nDni);

  const zavihek = (kljuc: string, label: string) => (
    <Link
      href={`/admin/statistika?z=${kljuc}&d=${searchParams.d || "30"}`}
      className={`px-4 py-2 rounded-lg text-sm font-semibold ${z === kljuc ? "bg-brand-navy text-white" : "text-slate-600 hover:bg-slate-100"}`}
    >
      {label}
    </Link>
  );
  const obdobje = (kljuc: string, label: string) => (
    <Link
      href={`/admin/statistika?z=${z}&d=${kljuc}`}
      className={`px-3 py-1.5 rounded-lg text-sm font-semibold ${String(searchParams.d || "30") === kljuc ? "bg-brand-navy text-white" : "text-slate-600 hover:bg-slate-100"}`}
    >
      {label}
    </Link>
  );

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">Statistika</h1>
          <p className="text-sm text-slate-500 mt-1">
            Lastno beleženje obiskov, anonimno in brez piškotkov. Šteje tudi obiskovalce, ki zavrnejo piškotke.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex gap-1 bg-white border border-slate-200 rounded-xl p-1">
            {zavihek("splet", "Spletna stran")}
            {zavihek("igra", "Igra ALPI")}
          </div>
          <div className="flex gap-1 bg-white border border-slate-200 rounded-xl p-1">
            {obdobje("danes", "Danes")}
            {obdobje("7", "7 dni")}
            {obdobje("30", "30 dni")}
            {obdobje("90", "90 dni")}
            {obdobje("365", "Leto")}
          </div>
        </div>
      </div>
      {z === "splet" ? await Splet(odNiz, vsiDnevi) : await Igra(odNiz, vsiDnevi)}
    </div>
  );
}

/* ---------- gradniki ---------- */

function Kartica({ naslov, vrednost, opis, barva }: { naslov: string; vrednost: string; opis?: string; barva?: string }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/70 p-5">
      <div className="text-sm text-slate-500">{naslov}</div>
      <div className={`text-3xl font-extrabold mt-1 ${barva || "text-brand-navy"}`}>{vrednost}</div>
      {opis && <div className="text-xs text-slate-500 mt-1">{opis}</div>}
    </div>
  );
}

function Okvir({ naslov, desno, children }: { naslov: string; desno?: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/70 p-5">
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <h2 className="font-bold text-brand-navy">{naslov}</h2>
        {desno && <span className="text-xs text-slate-500">{desno}</span>}
      </div>
      {children}
    </div>
  );
}

function Vrstice({ vrstice, barva = "bg-blue-500" }: { vrstice: { label: string; n: number; opis?: string }[]; barva?: string }) {
  const max = Math.max(1, ...vrstice.map((v) => v.n));
  if (!vrstice.length) return <p className="text-sm text-slate-500">Še ni podatkov.</p>;
  return (
    <div className="space-y-3">
      {vrstice.map((v) => (
        <div key={v.label}>
          <div className="flex justify-between text-sm mb-1">
            <span className="font-semibold text-slate-800">{v.label}</span>
            <span className="text-slate-600 tabular-nums">{v.opis ?? st(v.n)}</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100">
            <div className={`h-2.5 rounded-full ${barva}`} style={{ width: `${(v.n / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Stolpci({ dnevi, serije }: { dnevi: string[]; serije: { ime: string; barva: string; po: Record<string, number> }[] }) {
  const max = Math.max(1, ...serije.flatMap((s) => dnevi.map((d) => s.po[d] || 0)));
  const vsak = Math.ceil(dnevi.length / 10);
  return (
    <div>
      <div className="flex items-end gap-[2px] h-40">
        {dnevi.map((d) => (
          <div key={d} className="flex-1 flex items-end justify-center gap-[1px] h-full group relative">
            {serije.map((s) => (
              <div
                key={s.ime}
                className={`flex-1 max-w-[28px] rounded-t ${s.barva}`}
                style={{ height: `${((s.po[d] || 0) / max) * 100}%`, minHeight: s.po[d] ? 2 : 0 }}
              />
            ))}
            <div className="absolute bottom-full mb-1 hidden group-hover:block bg-brand-navy text-white text-xs rounded px-2 py-1 whitespace-nowrap z-10">
              {new Date(d).toLocaleDateString("sl-SI", { day: "numeric", month: "numeric" })}:{" "}
              {serije.map((s) => `${s.ime} ${s.po[d] || 0}`).join(" · ")}
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-[2px] mt-1">
        {dnevi.map((d, i) => (
          <div key={d} className="flex-1 text-[10px] text-slate-400 text-center">
            {i % vsak === 0 ? new Date(d).toLocaleDateString("sl-SI", { day: "numeric", month: "numeric" }) : ""}
          </div>
        ))}
      </div>
      <div className="flex gap-4 mt-3 text-xs text-slate-600">
        {serije.map((s) => (
          <span key={s.ime} className="flex items-center gap-1.5">
            <span className={`w-3 h-3 rounded ${s.barva}`} /> {s.ime}
          </span>
        ))}
      </div>
    </div>
  );
}

const poDnevih = (rows: { dan: string; n: number }[]) =>
  Object.fromEntries(rows.map((r) => [String(r.dan).slice(0, 10), Number(r.n)]));

/* ---------- spletna stran ---------- */

async function Splet(od: string, vsiDnevi: string[]) {
  const [skupaj, dnevno, viri, naprave, strani, lijak, prijaveDnevno, prijaveObdobje, prijaveMeseci, prviDan] = await Promise.all([
    q(sql`SELECT COUNT(*)::int AS ogledi, COUNT(DISTINCT (dan, obiskovalec))::int AS obiskovalci FROM obiski WHERE dan >= ${od};`),
    q(sql`SELECT dan::text AS dan, COUNT(DISTINCT obiskovalec)::int AS n FROM obiski WHERE dan >= ${od} GROUP BY dan;`),
    q(sql`
      WITH prvi AS (
        SELECT DISTINCT ON (dan, obiskovalec) dan, obiskovalec, vir FROM obiski
        WHERE dan >= ${od} AND vir <> 'Interno' ORDER BY dan, obiskovalec, cas
      ), prijavnica AS (
        SELECT DISTINCT dan, obiskovalec FROM obiski WHERE dan >= ${od} AND pot LIKE '/prijava%'
      )
      SELECT p.vir, COUNT(*)::int AS n, COUNT(pr.obiskovalec)::int AS prijavnica
      FROM prvi p LEFT JOIN prijavnica pr ON pr.dan = p.dan AND pr.obiskovalec = p.obiskovalec
      GROUP BY p.vir ORDER BY n DESC LIMIT 15;`),
    q(sql`SELECT naprava, COUNT(DISTINCT (dan, obiskovalec))::int AS n FROM obiski WHERE dan >= ${od} GROUP BY naprava ORDER BY n DESC;`),
    q(sql`SELECT pot, COUNT(*)::int AS n FROM obiski WHERE dan >= ${od} GROUP BY pot ORDER BY n DESC LIMIT 15;`),
    q(sql`
      SELECT
        COUNT(DISTINCT (dan, obiskovalec))::int AS vsi,
        COUNT(DISTINCT (dan, obiskovalec)) FILTER (WHERE pot = ANY(${PROGRAMI as any}))::int AS program,
        COUNT(DISTINCT (dan, obiskovalec)) FILTER (WHERE pot LIKE '/prijava%')::int AS prijavnica
      FROM obiski WHERE dan >= ${od};`),
    q(sql`SELECT (ustvarjeno AT TIME ZONE 'Europe/Ljubljana')::date::text AS dan, COUNT(*)::int AS n FROM prijave
          WHERE (ustvarjeno AT TIME ZONE 'Europe/Ljubljana')::date >= ${od} GROUP BY 1;`),
    q(sql`SELECT COUNT(*)::int AS n FROM prijave WHERE (ustvarjeno AT TIME ZONE 'Europe/Ljubljana')::date >= ${od};`),
    q(sql`SELECT to_char(date_trunc('month', ustvarjeno AT TIME ZONE 'Europe/Ljubljana'), 'YYYY-MM') AS mesec, COUNT(*)::int AS n
          FROM prijave GROUP BY 1 ORDER BY 1 DESC LIMIT 24;`),
    q(sql`SELECT MIN(dan)::text AS dan FROM obiski;`),
  ]);

  const s = skupaj[0] || { ogledi: 0, obiskovalci: 0 };
  const l = lijak[0] || { vsi: 0, program: 0, prijavnica: 0 };
  const prijave = Number(prijaveObdobje[0]?.n || 0);
  const vsiViri = viri.reduce((a: number, v: any) => a + Number(v.n), 0);
  const zacetek = prviDan[0]?.dan;

  return (
    <div className="space-y-5">
      {!zacetek && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-sm text-amber-900">
          Beleženje obiskov se je pravkar začelo, zato so številke še prazne. Prijave spodaj so že vse od začetka.
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Kartica naslov="Obiskovalci" vrednost={st(Number(s.obiskovalci))} opis={`${st(Number(s.ogledi))} ogledov strani`} />
        <Kartica naslov="Pogledali program" vrednost={st(Number(l.program))} opis={`${pct(Number(l.program), Number(l.vsi))} obiskovalcev`} />
        <Kartica naslov="Odprli prijavnico" vrednost={st(Number(l.prijavnica))} opis={`${pct(Number(l.prijavnica), Number(l.vsi))} obiskovalcev`} />
        <Kartica naslov="Oddane prijave" vrednost={st(prijave)} opis={`konverzija ${pct(prijave, Number(s.obiskovalci))}`} barva="text-emerald-600" />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <Okvir naslov="Pot do prijave" desno="koliko ljudi pride do katerega koraka">
            <Vrstice
              vrstice={[
                { label: "Obiskali stran", n: Number(l.vsi) },
                { label: "Pogledali program", n: Number(l.program), opis: `${st(Number(l.program))} · ${pct(Number(l.program), Number(l.vsi))}` },
                { label: "Odprli prijavnico", n: Number(l.prijavnica), opis: `${st(Number(l.prijavnica))} · ${pct(Number(l.prijavnica), Number(l.program))} od prejšnjega` },
                { label: "Oddali prijavo", n: prijave, opis: `${st(prijave)} · ${pct(prijave, Number(l.prijavnica))} od prejšnjega` },
              ]}
            />
          </Okvir>
        </div>
        <Okvir naslov="Naprave">
          <Vrstice
            barva="bg-brand-navy"
            vrstice={naprave.map((n: any) => ({ label: NAPRAVA[n.naprava] || n.naprava, n: Number(n.n), opis: `${st(Number(n.n))} · ${pct(Number(n.n), Number(s.obiskovalci))}` }))}
          />
        </Okvir>
      </div>

      <Okvir naslov="Obiskovalci in prijave po dnevih">
        <Stolpci
          dnevi={vsiDnevi}
          serije={[
            { ime: "Obiskovalci", barva: "bg-blue-500", po: poDnevih(dnevno as any) },
            { ime: "Prijave", barva: "bg-emerald-500", po: poDnevih(prijaveDnevno as any) },
          ]}
        />
      </Okvir>

      <div className="grid lg:grid-cols-2 gap-4">
        <Okvir naslov="Od kod prihajajo" desno="»Direktno« = vpisali naslov ali zaznamek">
          {viri.length ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-slate-500 uppercase">
                  <th className="text-left font-semibold pb-2">Vir</th>
                  <th className="text-right font-semibold pb-2">Obiskovalci</th>
                  <th className="text-right font-semibold pb-2">Delež</th>
                  <th className="text-right font-semibold pb-2">Prijavnica</th>
                </tr>
              </thead>
              <tbody>
                {viri.map((v: any) => (
                  <tr key={v.vir} className="border-t border-slate-100">
                    <td className="py-2 font-semibold text-slate-800">{v.vir}</td>
                    <td className="py-2 text-right tabular-nums">{st(Number(v.n))}</td>
                    <td className="py-2 text-right tabular-nums text-slate-500">{pct(Number(v.n), vsiViri)}</td>
                    <td className="py-2 text-right tabular-nums">{st(Number(v.prijavnica))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-slate-500">Še ni podatkov.</p>
          )}
        </Okvir>
        <Okvir naslov="Najbolj obiskane strani">
          <Vrstice barva="bg-brand-orange" vrstice={strani.map((p: any) => ({ label: p.pot, n: Number(p.n) }))} />
        </Okvir>
      </div>

      <Okvir naslov="Prijave po mesecih" desno="vse od začetka, iz oddanih prijav">
        <Vrstice
          barva="bg-emerald-500"
          vrstice={prijaveMeseci.map((m: any) => ({
            label: new Date(m.mesec + "-01").toLocaleDateString("sl-SI", { month: "long", year: "numeric" }),
            n: Number(m.n),
          }))}
        />
      </Okvir>
      {zacetek && (
        <p className="text-xs text-slate-500">
          Obiski se beležijo od {new Date(zacetek).toLocaleDateString("sl-SI")}. Obiskovalec se šteje enkrat na dan.
        </p>
      )}
    </div>
  );
}

/* ---------- igra ---------- */

async function Igra(od: string, vsiDnevi: string[]) {
  const [obiskiIgre, dogodki, dnevnoObiski, dnevnoVoznje, discipline, naprave, igralci, zadnji, rezDnevno] = await Promise.all([
    q(sql`SELECT COUNT(DISTINCT (dan, obiskovalec))::int AS n FROM obiski WHERE dan >= ${od} AND pot = '/igra';`),
    q(sql`SELECT dogodek, COUNT(*)::int AS n, COUNT(DISTINCT (dan, obiskovalec))::int AS ljudje FROM igra_dogodki WHERE dan >= ${od} GROUP BY dogodek;`),
    q(sql`SELECT dan::text AS dan, COUNT(DISTINCT obiskovalec)::int AS n FROM igra_dogodki WHERE dan >= ${od} AND dogodek = 'odprl' GROUP BY dan;`),
    q(sql`SELECT dan::text AS dan, COUNT(*)::int AS n FROM igra_dogodki WHERE dan >= ${od} AND dogodek = 'cilj' GROUP BY dan;`),
    q(sql`SELECT disc, proga, COUNT(*)::int AS n FROM igra_dogodki WHERE dan >= ${od} AND dogodek = 'cilj' GROUP BY disc, proga ORDER BY n DESC;`),
    q(sql`SELECT naprava, COUNT(DISTINCT (dan, obiskovalec))::int AS n FROM igra_dogodki WHERE dan >= ${od} AND dogodek = 'odprl' GROUP BY naprava ORDER BY n DESC;`),
    q(sql`SELECT COUNT(DISTINCT lower(ime))::int AS ljudje, COUNT(*)::int AS rezultati FROM igra_rezultati;`),
    q(sql`SELECT ime, k, val, datum::text AS datum FROM igra_rezultati ORDER BY ustvarjeno DESC LIMIT 15;`),
    q(sql`SELECT datum::text AS dan, COUNT(*)::int AS n FROM igra_rezultati WHERE datum >= ${od} GROUP BY datum;`),
  ]);
  const d = (k: string) => dogodki.find((x: any) => x.dogodek === k) || { n: 0, ljudje: 0 };
  const odprl = d("odprl"), zacel = d("zacel"), cilj = d("cilj"), shranil = d("shranil");
  const ig = igralci[0] || { ljudje: 0, rezultati: 0 };
  const odprliIgro = Math.max(Number(odprl.ljudje), Number(obiskiIgre[0]?.n || 0));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Kartica naslov="Odprli igro" vrednost={st(odprliIgro)} opis="obiskovalci" />
        <Kartica naslov="Začeli igrati" vrednost={st(Number(zacel.ljudje))} opis={`${pct(Number(zacel.ljudje), odprliIgro)} · ${st(Number(zacel.n))} startov`} />
        <Kartica naslov="Vožnje do cilja" vrednost={st(Number(cilj.n))} opis={`${st(Number(cilj.ljudje))} igralcev`} />
        <Kartica naslov="Shranili rezultat" vrednost={st(Number(shranil.n))} opis={`${st(Number(shranil.ljudje))} igralcev`} barva="text-emerald-600" />
        <Kartica naslov="Na lestvicah" vrednost={st(Number(ig.ljudje))} opis={`${st(Number(ig.rezultati))} rezultatov skupaj`} />
      </div>

      <Okvir naslov="Po dnevih">
        <Stolpci
          dnevi={vsiDnevi}
          serije={[
            { ime: "Odprli igro", barva: "bg-blue-500", po: poDnevih(dnevnoObiski as any) },
            { ime: "Vožnje do cilja", barva: "bg-brand-orange", po: poDnevih(dnevnoVoznje as any) },
            { ime: "Shranjeni rezultati", barva: "bg-emerald-500", po: poDnevih(rezDnevno as any) },
          ]}
        />
      </Okvir>

      <div className="grid lg:grid-cols-3 gap-4">
        <Okvir naslov="Pot v igri">
          <Vrstice
            vrstice={[
              { label: "Odprli igro", n: odprliIgro },
              { label: "Začeli igrati", n: Number(zacel.ljudje), opis: `${st(Number(zacel.ljudje))} · ${pct(Number(zacel.ljudje), odprliIgro)}` },
              { label: "Prišli v cilj", n: Number(cilj.ljudje), opis: `${st(Number(cilj.ljudje))} · ${pct(Number(cilj.ljudje), Number(zacel.ljudje))}` },
              { label: "Shranili rezultat", n: Number(shranil.ljudje), opis: `${st(Number(shranil.ljudje))} · ${pct(Number(shranil.ljudje), Number(cilj.ljudje))}` },
            ]}
          />
        </Okvir>
        <Okvir naslov="Discipline" desno="vožnje do cilja">
          <Vrstice
            barva="bg-brand-orange"
            vrstice={discipline.map((x: any) => ({ label: `${DISC[x.disc] || x.disc} · ${PROGA[x.proga] || x.proga}`, n: Number(x.n) }))}
          />
        </Okvir>
        <Okvir naslov="Naprave">
          <Vrstice barva="bg-brand-navy" vrstice={naprave.map((n: any) => ({ label: NAPRAVA[n.naprava] || n.naprava, n: Number(n.n) }))} />
        </Okvir>
      </div>

      <Okvir naslov="Zadnji shranjeni rezultati" desno="vse od začetka igre">
        {zadnji.length ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-slate-500 uppercase">
                <th className="text-left font-semibold pb-2">Datum</th>
                <th className="text-left font-semibold pb-2">Ime</th>
                <th className="text-left font-semibold pb-2">Disciplina</th>
                <th className="text-right font-semibold pb-2">Rezultat</th>
              </tr>
            </thead>
            <tbody>
              {zadnji.map((r: any, i: number) => {
                const [dd, pp] = String(r.k).split("_");
                const val = Number(r.val);
                return (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="py-2 text-slate-500">{new Date(r.datum).toLocaleDateString("sl-SI")}</td>
                    <td className="py-2 font-semibold text-slate-800">{r.ime}</td>
                    <td className="py-2 text-slate-600">{DISC[dd] || dd} · {PROGA[pp] || pp}</td>
                    <td className="py-2 text-right tabular-nums">
                      {pp === "park" ? `${st(Math.round(val))} točk` : pp === "free" ? `${st(Math.round(val))}` : casF(val)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-slate-500">Še ni rezultatov.</p>
        )}
      </Okvir>
      <p className="text-xs text-slate-500">
        Odprtja, starti in vožnje se beležijo od objave te statistike. Shranjeni rezultati so iz lestvice igre in segajo do začetka igre.
      </p>
    </div>
  );
}
