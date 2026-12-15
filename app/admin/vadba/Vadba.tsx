"use client";

// Telefonski vnos prisotnosti — za učitelje (vidijo samo svoje skupine) in za Alpsko šolo.
// Seznam skupin → tap na skupino → odkljukaj manjkajoče → Shrani.
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft, Check, X, Loader2, Search, Phone, Mail, UserPlus, Lock, ChevronRight, Info, Users, CalendarDays, Clock,
} from "lucide-react";
import { opombaStarsa, podatkiPrijavnice } from "@/lib/izvozPrijav";
import PrisotnostZavihki from "../prisotnost/PrisotnostZavihki";

type SkupinaSeznam = {
  id: number; naziv: string; program_slug: string; program_naziv: string; dan: string | null; ura: string | null;
  lokacija: string | null; ucitelj: string | null; st_otrok: number; danes_id: number | null;
  danes_shranjeno: string | null; danes_prisotnih: number; zadnja_vadba: string | null;
};
type Jaz = { ime: string; vloga: string; admin: boolean; ucitelj: boolean };
type Otrok = {
  id: number; otrok_ime: string; otrok_priimek: string; otrok_rojstvo: string | null; otrok_znanje: string | null;
  starsi_ime: string; starsi_priimek: string; telefon: string | null; email: string | null; naslov: string | null; posta: string | null;
  opomba: string | null; opomba_interna: string | null; dodatno: Record<string, any> | null;
  prisoten: boolean | null; gost: boolean; maticna_skupina: string | null;
};
type Vadba = {
  skupina: { id: number; naziv: string; program_naziv: string; dan: string | null; ura: string | null; lokacija: string | null; ucitelj: string | null };
  datum: string;
  srecanje: { id: number; trajanje_min: number; shranjeno_ob: string | null; zaklenjeno: boolean } | null;
  otroci: Otrok[];
  admin: boolean;
};

const danesISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Ljubljana" });
const premakniDan = (iso: string, d: number) => {
  const x = new Date(`${iso}T12:00:00`);
  x.setDate(x.getDate() + d);
  return x.toLocaleDateString("sv-SE");
};
const lepDatum = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("sl-SI", { weekday: "long", day: "numeric", month: "numeric" });
const starost = (d?: string | null) => {
  if (!d) return null;
  const r = new Date(d);
  if (isNaN(r.getTime())) return null;
  const n = new Date();
  let l = n.getFullYear() - r.getFullYear();
  if (n < new Date(n.getFullYear(), r.getMonth(), r.getDate())) l--;
  return l;
};
const ZNANJE: Record<string, string> = { zacetnik: "začetnik", osnovno: "osnovno", srednje: "srednje", napredno: "napredno", tekmovalno: "tekmovalno" };
const imena = (u: string | null) => (u || "").split(";").map((x) => x.trim()).filter(Boolean).join(", ");
// Alergije iz prijavnice, če so navedene (»Ne« ne šteje)
const alergije = (o: Otrok) => {
  const d = o.dodatno && typeof o.dodatno === "object" ? o.dodatno : {};
  const v = Object.entries(d).find(([k]) => /alergij/i.test(k))?.[1];
  const t = String(v ?? "").trim();
  return t && !/^(ne|ni|nima|brez|-|—)$/i.test(t) ? t : "";
};
const TRAJANJA = [45, 60, 90, 120, 180, 240, 300, 360];

function Stran() {
  const router = useRouter();
  const sp = useSearchParams();
  const izbrana = parseInt(sp.get("s") || "0") || 0;
  const datum = (sp.get("d") || danesISO()).slice(0, 10);

  const [jaz, setJaz] = useState<Jaz | null>(null);
  const [skupine, setSkupine] = useState<SkupinaSeznam[] | null>(null);
  const [napaka, setNapaka] = useState("");

  const naloziSeznam = useCallback(() => {
    fetch("/api/vadba", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.error) return setNapaka(d.error);
        setJaz(d.jaz);
        setSkupine(d.skupine || []);
      })
      .catch(() => setNapaka("Povezava ni uspela. Preveri internet in poskusi znova."));
  }, []);
  useEffect(() => { naloziSeznam(); }, [naloziSeznam]);

  const odpri = (id: number, d = datum) => router.push(`/admin/vadba?s=${id}${d !== danesISO() ? `&d=${d}` : ""}`);
  const nazaj = () => { router.push("/admin/vadba"); naloziSeznam(); };

  return (
    <div>
      {jaz && !jaz.ucitelj && <PrisotnostZavihki />}
      {napaka && <div className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{napaka}</div>}
      {izbrana ? (
        <VadbaSkupine key={`${izbrana}-${datum}`} id={izbrana} datum={datum} jaz={jaz} nazaj={nazaj} menjajDatum={(d) => odpri(izbrana, d)} />
      ) : (
        <SeznamSkupin skupine={skupine} jaz={jaz} odpri={(id) => odpri(id, danesISO())} />
      )}
    </div>
  );
}

// ---------------- Seznam skupin ----------------

function SeznamSkupin({ skupine, jaz, odpri }: { skupine: SkupinaSeznam[] | null; jaz: Jaz | null; odpri: (id: number) => void }) {
  const [q, setQ] = useState("");
  const [program, setProgram] = useState("");
  if (!skupine || !jaz) return <div className="grid place-items-center py-20"><Loader2 className="animate-spin text-brand-orange" /></div>;

  const programi = Array.from(new Map(skupine.map((s) => [s.program_slug, s.program_naziv])).entries());
  const iskanje = q.trim().toLowerCase();
  const prikazane = skupine.filter(
    (s) =>
      (!program || s.program_slug === program) &&
      (!iskanje || `${s.naziv} ${s.lokacija || ""} ${s.ucitelj || ""}`.toLowerCase().includes(iskanje))
  );
  const poProgramih = prikazane.reduce((m: Record<string, SkupinaSeznam[]>, s) => ((m[s.program_naziv] ||= []).push(s), m), {});
  const vec = skupine.length > 6;

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-[22px] font-extrabold text-brand-navy">Živijo, {jaz.ime.split(" ")[0]} 👋</h1>
        <p className="text-sm capitalize text-[#5B6B7B]">{lepDatum(danesISO())}</p>
      </div>

      {skupine.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-6 text-center">
          <Users className="mx-auto mb-2 text-slate-400" />
          <p className="font-bold text-brand-navy">Še nimaš dodeljene skupine</p>
          <p className="mt-1 text-sm text-slate-600">Ko ti Alpska šola dodeli skupino, se prikaže tukaj.</p>
        </div>
      ) : (
        <>
          {vec && (
            <div className="mb-3 space-y-2">
              <div className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3">
                <Search size={16} className="text-slate-400" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Išči skupino, vrtec, učitelja …" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
                {q && <button onClick={() => setQ("")} aria-label="Počisti"><X size={16} className="text-slate-400" /></button>}
              </div>
              {programi.length > 1 && (
                <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1">
                  {[["", "Vse"], ...programi].map(([slug, naziv]) => (
                    <button
                      key={slug || "vse"}
                      onClick={() => setProgram(slug)}
                      className={`shrink-0 rounded-full border px-3 py-1.5 text-[13px] font-semibold ${program === slug ? "border-brand-navy bg-brand-navy text-white" : "border-slate-200 bg-white text-brand-navy"}`}
                    >
                      {naziv}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {Object.entries(poProgramih).map(([naziv, seznam]) => (
            <section key={naziv} className="mb-4">
              {programi.length > 1 && <h2 className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-[0.06em] text-[#5B6B7B]">{naziv}</h2>}
              <ul className="space-y-2">
                {seznam.map((s) => {
                  const vpisano = !!s.danes_shranjeno;
                  return (
                    <li key={s.id}>
                      <button onClick={() => odpri(s.id)} className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left active:bg-orange-50">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[17px] font-extrabold text-brand-navy">{s.naziv}</div>
                          <div className="mt-0.5 truncate text-[13px] text-[#5B6B7B]">
                            {[[s.dan, s.ura].filter(Boolean).join(" "), s.lokacija, jaz.ucitelj ? null : imena(s.ucitelj) && `👤 ${imena(s.ucitelj)}`].filter(Boolean).join(" · ") || `${s.st_otrok} otrok`}
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5 text-[12px] font-semibold">
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-brand-navy">👥 {s.st_otrok}</span>
                            {vpisano ? (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800">✓ Danes vpisano · {s.danes_prisotnih}/{s.st_otrok}</span>
                            ) : s.zadnja_vadba ? (
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[#5B6B7B]">Zadnja vadba {new Date(`${s.zadnja_vadba}T12:00:00`).toLocaleDateString("sl-SI")}</span>
                            ) : null}
                          </div>
                        </div>
                        <ChevronRight className="shrink-0 text-slate-300" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {prikazane.length === 0 && <p className="py-8 text-center text-sm text-slate-500">Ni zadetkov.</p>}
        </>
      )}

      {jaz.ucitelj && (
        <p className="mt-6 px-2 text-center text-[12px] text-slate-500">
          📱 Nasvet: v brskalniku izberi »Deli« → »Dodaj na domači zaslon« in prisotnost odpiraš kot aplikacijo.
        </p>
      )}
    </div>
  );
}

// ---------------- Vadba ene skupine ----------------

function VadbaSkupine({ id, datum, jaz, nazaj, menjajDatum }: {
  id: number; datum: string; jaz: Jaz | null; nazaj: () => void; menjajDatum: (d: string) => void;
}) {
  const [v, setV] = useState<Vadba | null>(null);
  const [prisotni, setPrisotni] = useState<Record<number, boolean>>({});
  const [gostje, setGostje] = useState<Otrok[]>([]);
  const [trajanje, setTrajanje] = useState(60);
  const [napaka, setNapaka] = useState("");
  const [shranjujem, setShranjujem] = useState(false);
  const [shranjeno, setShranjeno] = useState(false);
  const [spremenjeno, setSpremenjeno] = useState(false);
  const [podrobno, setPodrobno] = useState<Otrok | null>(null);
  const [isceGosta, setIsceGosta] = useState(false);

  useEffect(() => {
    fetch(`/api/vadba?skupina=${id}&datum=${datum}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: Vadba & { error?: string }) => {
        if (d.error) return setNapaka(d.error);
        setV(d);
        const novo = !d.srecanje?.shranjeno_ob;
        // Nova vadba: privzeto so vsi prisotni — odkljukaš samo manjkajoče
        const m: Record<number, boolean> = {};
        for (const o of d.otroci) m[o.id] = novo && !o.gost ? true : !!o.prisoten;
        setPrisotni(m);
        setGostje(d.otroci.filter((o) => o.gost));
        setTrajanje(d.srecanje?.trajanje_min || 60);
      })
      .catch(() => setNapaka("Povezava ni uspela. Preveri internet in poskusi znova."));
  }, [id, datum]);

  if (napaka && !v) return <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{napaka} <button onClick={nazaj} className="ml-2 font-bold underline">Nazaj</button></div>;
  if (!v) return <div className="grid place-items-center py-20"><Loader2 className="animate-spin text-brand-orange" /></div>;

  const zaklenjeno = !!v.srecanje?.zaklenjeno && !v.admin;
  const clani = v.otroci.filter((o) => !o.gost);
  const vsi = [...clani, ...gostje];
  const stPrisotnih = vsi.filter((o) => prisotni[o.id]).length;
  const nova = !v.srecanje?.shranjeno_ob;
  const danes = danesISO();
  const vcerajISO = premakniDan(danes, -1);
  // Telefonska vrstica administracije je spodaj (64 px); učitelji je nimajo
  const odmik = jaz?.ucitelj ? "bottom-0" : "bottom-16 lg:bottom-0";

  const preklopi = (oid: number) => {
    if (zaklenjeno) return;
    setPrisotni((p) => ({ ...p, [oid]: !p[oid] }));
    setSpremenjeno(true);
    setShranjeno(false);
  };
  const vsiNa = (val: boolean) => {
    if (zaklenjeno) return;
    setPrisotni(Object.fromEntries(vsi.map((o) => [o.id, val])));
    setSpremenjeno(true);
    setShranjeno(false);
  };

  const shrani = async () => {
    setShranjujem(true);
    setNapaka("");
    try {
      const r = await fetch("/api/vadba", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          termin_id: id,
          datum,
          trajanje_min: trajanje,
          prisotnost: vsi.map((o) => ({ prijava_id: o.id, prisoten: !!prisotni[o.id], gost: gostje.some((g) => g.id === o.id) })),
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setNapaka(d.error || "Shranjevanje ni uspelo. Poskusi znova.");
      setShranjeno(true);
      setSpremenjeno(false);
      setV({ ...v, srecanje: { id: d.srecanje_id, trajanje_min: trajanje, shranjeno_ob: new Date().toISOString(), zaklenjeno: false } });
    } catch {
      setNapaka("Ni povezave. Kljukice so še na zaslonu — poskusi shraniti znova, ko boš imel signal.");
    } finally {
      setShranjujem(false);
    }
  };

  const dodajGosta = (o: Otrok) => {
    if (vsi.some((x) => x.id === o.id)) return;
    setGostje((g) => [...g, { ...o, gost: true }]);
    setPrisotni((p) => ({ ...p, [o.id]: true }));
    setSpremenjeno(true);
    setShranjeno(false);
    setIsceGosta(false);
  };
  const odstraniGosta = (oid: number) => {
    setGostje((g) => g.filter((x) => x.id !== oid));
    setSpremenjeno(true);
    setShranjeno(false);
  };

  return (
    <div className="pb-24">
      {/* Glava */}
      <div className="mb-3 flex items-start gap-2">
        <button onClick={nazaj} aria-label="Nazaj na skupine" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white">
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0">
          <div className="text-[12px] text-[#5B6B7B]">{v.skupina.program_naziv}</div>
          <h1 className="truncate text-[20px] font-extrabold leading-tight text-brand-navy">{v.skupina.naziv}</h1>
          <div className="truncate text-[12px] text-[#5B6B7B]">{[[v.skupina.dan, v.skupina.ura].filter(Boolean).join(" "), v.skupina.lokacija, imena(v.skupina.ucitelj) && `👤 ${imena(v.skupina.ucitelj)}`].filter(Boolean).join(" · ")}</div>
        </div>
      </div>

      {/* Datum */}
      <div className="mb-3 flex gap-1.5">
        {[[danes, "Danes"], [vcerajISO, "Včeraj"]].map(([d, l]) => (
          <button key={d} onClick={() => menjajDatum(d)} className={`h-10 rounded-xl px-4 text-sm font-bold ${datum === d ? "bg-brand-navy text-white" : "border border-slate-200 bg-white text-brand-navy"}`}>{l}</button>
        ))}
        <label className={`relative flex h-10 flex-1 items-center gap-1.5 rounded-xl px-3 text-sm font-bold ${datum !== danes && datum !== vcerajISO ? "bg-brand-navy text-white" : "border border-slate-200 bg-white text-brand-navy"}`}>
          <CalendarDays size={15} />
          <span className="truncate">{datum !== danes && datum !== vcerajISO ? new Date(`${datum}T12:00:00`).toLocaleDateString("sl-SI") : "Drug dan"}</span>
          <input type="date" value={datum} max={danes} onChange={(e) => e.target.value && menjajDatum(e.target.value)} className="absolute inset-0 opacity-0" aria-label="Izberi datum" />
        </label>
      </div>

      {/* Stanje vadbe */}
      {zaklenjeno ? (
        <div className="mb-3 flex items-start gap-2 rounded-xl bg-slate-100 p-3 text-[13px] text-slate-700"><Lock size={15} className="mt-0.5 shrink-0" /> Vadba je zaklenjena (minilo je več kot 24 ur). Če je treba kaj popraviti, sporoči Alpski šoli.</div>
      ) : nova ? (
        <div className="mb-3 rounded-xl bg-amber-50 p-3 text-[13px] text-amber-900">Vadba še ni vpisana. <strong>Vsi so označeni kot prisotni</strong> — tapni otroke, ki jih ni, in na koncu <strong>Shrani</strong>.</div>
      ) : (
        <div className="mb-3 rounded-xl bg-emerald-50 p-3 text-[13px] text-emerald-900">✓ Vpisano {new Date(v.srecanje!.shranjeno_ob!).toLocaleString("sl-SI", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}. Spremembe znova shrani.</div>
      )}

      {/* Števec in hitri gumbi */}
      <div className="mb-2 flex items-center gap-2 px-1">
        <span className="text-[15px] font-extrabold text-brand-navy">Prisotnih {stPrisotnih} / {vsi.length}</span>
        {!zaklenjeno && vsi.length > 0 && (
          <span className="ml-auto flex gap-1">
            <button onClick={() => vsiNa(true)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-bold text-emerald-700">Vsi ✓</button>
            <button onClick={() => vsiNa(false)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-bold text-slate-500">Nihče</button>
          </span>
        )}
      </div>

      {/* Otroci */}
      {vsi.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">V tej skupini še ni otrok.</div>
      ) : (
        <ul className="space-y-1.5">
          {vsi.map((o) => {
            const da = !!prisotni[o.id];
            const jeGost = gostje.some((g) => g.id === o.id);
            const al = alergije(o);
            const imaOpombo = !!(opombaStarsa(o.opomba, o.dodatno) || o.opomba_interna);
            const let_ = starost(o.otrok_rojstvo);
            return (
              <li key={o.id} className={`flex items-stretch overflow-hidden rounded-2xl border bg-white ${da ? "border-emerald-300" : "border-red-200"}`}>
                <button onClick={() => preklopi(o.id)} disabled={zaklenjeno} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 pr-1 text-left active:bg-slate-50">
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full text-white ${da ? "bg-emerald-500" : "bg-red-400"}`} aria-hidden="true">
                    {da ? <Check size={24} strokeWidth={3} /> : <X size={22} strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[16px] font-bold ${da ? "text-brand-navy" : "text-slate-400 line-through decoration-1"}`}>{o.otrok_ime} {o.otrok_priimek}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[12px] text-[#5B6B7B]">
                      {let_ !== null && <span>{let_} let</span>}
                      {o.otrok_znanje && <span>· {ZNANJE[o.otrok_znanje] || o.otrok_znanje}</span>}
                      {jeGost && <span className="rounded bg-sky-100 px-1.5 font-semibold text-sky-800">gost{o.maticna_skupina ? ` · ${o.maticna_skupina}` : ""}</span>}
                      {al && <span className="rounded bg-red-100 px-1.5 font-semibold text-red-800">⚠️ {al}</span>}
                      {imaOpombo && <span className="rounded bg-amber-100 px-1.5 font-semibold text-amber-900">📝 opomba</span>}
                    </span>
                  </span>
                  <span className="sr-only">{da ? "prisoten — tapni za odsoten" : "odsoten — tapni za prisoten"}</span>
                </button>
                <button onClick={() => setPodrobno(o)} aria-label={`Podatki: ${o.otrok_ime}`} className="grid w-12 shrink-0 place-items-center border-l border-slate-100 text-slate-400 active:bg-slate-50">
                  <Info size={19} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {!zaklenjeno && (
        <button onClick={() => setIsceGosta(true)} className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-white text-[14px] font-bold text-brand-navy">
          <UserPlus size={17} /> Dodaj otroka iz druge skupine
        </button>
      )}

      {/* Trajanje (za ure učiteljev) */}
      {!zaklenjeno && (
        <label className="mt-3 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-[14px] text-brand-navy">
          <Clock size={16} className="text-slate-400" /> Trajanje vadbe
          <select value={trajanje} onChange={(e) => { setTrajanje(parseInt(e.target.value)); setSpremenjeno(true); setShranjeno(false); }} className="ml-auto rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[14px] font-bold">
            {Array.from(new Set([...TRAJANJA, trajanje])).sort((a, b) => a - b).map((m) => (
              <option key={m} value={m}>{m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`}</option>
            ))}
          </select>
        </label>
      )}

      {napaka && <div className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{napaka}</div>}

      {/* Shrani */}
      {!zaklenjeno && vsi.length > 0 && (
        <div className={`fixed inset-x-0 ${odmik} z-30 border-t border-slate-200 bg-white/95 p-3 pb-[max(12px,env(safe-area-inset-bottom))] backdrop-blur lg:left-[200px]`}>
          <div className="mx-auto max-w-2xl">
            <button
              onClick={shrani}
              disabled={shranjujem || (!nova && !spremenjeno)}
              className={`flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-extrabold text-white disabled:opacity-60 ${shranjeno ? "bg-emerald-600" : "bg-brand-orange"}`}
            >
              {shranjujem ? <Loader2 className="animate-spin" /> : shranjeno ? <>✓ Shranjeno · {stPrisotnih}/{vsi.length}</> : <>Shrani prisotnost · {stPrisotnih}/{vsi.length}</>}
            </button>
          </div>
        </div>
      )}

      {podrobno && <Podrobnosti o={podrobno} zapri={() => setPodrobno(null)} />}
      {isceGosta && <IsciGosta skupina={id} zeNa={vsi.map((o) => o.id)} izberi={dodajGosta} zapri={() => setIsceGosta(false)} odstrani={odstraniGosta} gostje={gostje} />}
    </div>
  );
}

// ---------------- Podatki otroka (spodnji list) ----------------

function List({ naslov, zapri, children }: { naslov: string; zapri: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={zapri}>
      <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start gap-2">
          <h2 className="min-w-0 flex-1 text-[19px] font-extrabold text-brand-navy">{naslov}</h2>
          <button onClick={zapri} aria-label="Zapri" className="grid h-9 w-9 place-items-center rounded-full bg-slate-100"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Podrobnosti({ o, zapri }: { o: Otrok; zapri: () => void }) {
  const op = opombaStarsa(o.opomba, o.dodatno);
  const podatki = podatkiPrijavnice(o as any);
  return (
    <List naslov={`${o.otrok_ime} ${o.otrok_priimek}`} zapri={zapri}>
      <div className="mb-4 rounded-2xl bg-slate-50 p-4">
        <div className="text-[12px] text-[#5B6B7B]">Starš</div>
        <div className="text-[16px] font-bold text-brand-navy">{o.starsi_ime} {o.starsi_priimek}</div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {o.telefon && <a href={`tel:${o.telefon}`} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 text-[15px] font-bold text-white"><Phone size={17} /> Pokliči</a>}
          {o.email && <a href={`mailto:${o.email}`} className="flex h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-[15px] font-bold text-brand-navy"><Mail size={17} /> E-pošta</a>}
        </div>
        {(o.telefon || o.email) && (
          <div className="mt-2 space-y-0.5 text-center text-[13px] text-[#5B6B7B]">
            {o.telefon && <div><a href={`tel:${o.telefon}`} className="font-semibold text-brand-navy">{o.telefon}</a></div>}
            {o.email && <div className="break-all"><a href={`mailto:${o.email}`}>{o.email}</a></div>}
          </div>
        )}
      </div>
      {o.opomba_interna && (
        <div className="mb-3 rounded-2xl border border-amber-200 bg-amber-50 p-3">
          <div className="text-[12px] font-bold text-amber-900">📝 Opomba Alpske šole</div>
          <div className="whitespace-pre-line text-[14px] text-slate-800">{o.opomba_interna}</div>
        </div>
      )}
      {op && (
        <div className="mb-3 rounded-2xl border border-slate-200 p-3">
          <div className="text-[12px] font-bold text-[#5B6B7B]">Opomba starša</div>
          <div className="whitespace-pre-line text-[14px] text-slate-800">{op}</div>
        </div>
      )}
      <dl className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
        {[["Datum rojstva", o.otrok_rojstvo ? new Date(o.otrok_rojstvo).toLocaleDateString("sl-SI") : ""], ...podatki].filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="flex gap-3 px-3 py-2.5 text-[14px]">
            <dt className="w-32 shrink-0 text-[#5B6B7B]">{k}</dt>
            <dd className="min-w-0 break-words font-semibold text-brand-navy">{v}</dd>
          </div>
        ))}
      </dl>
    </List>
  );
}

// ---------------- Gost iz druge skupine ----------------

function IsciGosta({ skupina, zeNa, izberi, zapri, gostje, odstrani }: {
  skupina: number; zeNa: number[]; izberi: (o: Otrok) => void; zapri: () => void; gostje: Otrok[]; odstrani: (id: number) => void;
}) {
  const [q, setQ] = useState("");
  const [rez, setRez] = useState<any[] | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      fetch(`/api/vadba?skupina=${skupina}&iskanje=${encodeURIComponent(q.trim())}`)
        .then((r) => r.json())
        .then((d) => setRez(d.otroci || []))
        .catch(() => setRez([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q, skupina]);
  const prikazani = useMemo(() => (rez || []).filter((o) => !zeNa.includes(o.id)), [rez, zeNa]);

  return (
    <List naslov="Dodaj otroka iz druge skupine" zapri={zapri}>
      <p className="mb-3 text-[13px] text-slate-600">Otrok je danes pri tebi kot gost — v svoji skupini ostane. Če se preseli za stalno, to uredi Alpska šola.</p>
      {gostje.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {gostje.map((g) => (
            <span key={g.id} className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-3 py-1.5 text-[13px] font-semibold text-sky-900">
              {g.otrok_ime} {g.otrok_priimek}
              <button onClick={() => odstrani(g.id)} aria-label={`Odstrani ${g.otrok_ime}`}><X size={14} /></button>
            </span>
          ))}
        </div>
      )}
      <div className="mb-3 flex h-12 items-center gap-2 rounded-xl border border-slate-200 px-3">
        <Search size={17} className="text-slate-400" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ime ali priimek otroka" className="min-w-0 flex-1 bg-transparent text-[16px] outline-none" />
      </div>
      {rez === null ? (
        <div className="py-6 text-center"><Loader2 className="mx-auto animate-spin text-brand-orange" /></div>
      ) : prikazani.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">Ni zadetkov.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {prikazani.map((o) => (
            <li key={o.id}>
              <button
                onClick={() => izberi({ ...o, prisoten: true, gost: true, maticna_skupina: o.skupina })}
                className="flex w-full items-center gap-3 py-3 text-left active:bg-slate-50"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sky-100 text-sky-800"><UserPlus size={18} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-bold text-brand-navy">{o.otrok_ime} {o.otrok_priimek}</span>
                  <span className="block truncate text-[12px] text-[#5B6B7B]">{o.skupina}{starost(o.otrok_rojstvo) !== null ? ` · ${starost(o.otrok_rojstvo)} let` : ""}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </List>
  );
}

export default function VadbaStran() {
  return (
    <Suspense fallback={null}>
      <Stran />
    </Suspense>
  );
}
