"use client";

import { useState, useEffect } from "react";
import { Users, Loader2, UserPlus, Trash2, Check, X, KeyRound, Pencil, ShieldCheck, Send, Copy } from "lucide-react";
import { RAZDELKI, PRIVZETE_ZAPOSLENI } from "@/lib/pravice";

type Admin = {
  id: number;
  ime: string;
  email: string;
  vloga: string;
  pravice: string | null;
  ustvarjeno: string;
};

// Razdelki, razvrščeni po skupinah — za izbiro pravic
const PO_SKUPINAH = RAZDELKI.reduce((m: Record<string, typeof RAZDELKI>, r) => {
  (m[r.skupina] ??= []).push(r);
  return m;
}, {});

const IME_VLOGE: Record<string, string> = { admin: "ADMIN", zaposleni: "ZAPOSLENI", ucitelj: "UČITELJ" };
const ZNACKA: Record<string, string> = {
  admin: "bg-orange-100 text-brand-orange",
  zaposleni: "bg-slate-100 text-slate-600",
  ucitelj: "bg-emerald-100 text-emerald-700",
};

function razcleni(p: string | null): string[] {
  try {
    return p ? JSON.parse(p) : [];
  } catch {
    return [];
  }
}

export default function UporabnikiPage() {
  const [admini, setAdmini] = useState<Admin[]>([]);
  const [loading, setLoading] = useState(true);
  const [odprt, setOdprt] = useState(false);
  const [shranjujem, setShranjujem] = useState(false);
  const [napaka, setNapaka] = useState("");
  const [ime, setIme] = useState("");
  const [email, setEmail] = useState("");
  const [geslo, setGeslo] = useState("");
  const [vloga, setVloga] = useState("zaposleni");
  const [novePravice, setNovePravice] = useState<string[]>(PRIVZETE_ZAPOSLENI);
  const [urejam, setUrejam] = useState<Admin | null>(null);
  // Vabilo učitelju: Zoja vpiše ime in e-naslov, učitelj si sam nastavi geslo
  const [vabilo, setVabilo] = useState(false);
  const [vIme, setVIme] = useState("");
  const [vEmail, setVEmail] = useState("");
  const [vNapaka, setVNapaka] = useState("");
  const [vVloga, setVVloga] = useState<"ucitelj" | "zaposleni" | "admin">("ucitelj");
  const [vPravice, setVPravice] = useState<string[]>(PRIVZETE_ZAPOSLENI);
  const [vVseSkupine, setVVseSkupine] = useState(true);
  const [vSkupine, setVSkupine] = useState<number[]>([]);
  const [poslano, setPoslano] = useState<{ email: string; povezava: string } | null>(null);
  const [kopirano, setKopirano] = useState(false);

  const povabi = async (obstojeci?: Admin) => {
    if (obstojeci && !confirm(`Pošljem ${obstojeci.ime} e-mail s povezavo za nastavitev gesla?`)) return;
    setShranjujem(true);
    setVNapaka("");
    try {
      const r = await fetch("/api/admin/vabila", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(obstojeci ? { id: obstojeci.id, ponovno: true } : { ime: vIme, email: vEmail, vloga: vVloga, pravice: vPravice, vse_skupine: vVseSkupine, termin_ids: vSkupine }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (obstojeci) alert(d.error || "Vabila ni bilo mogoče poslati.");
        else setVNapaka(d.error || "Vabila ni bilo mogoče poslati.");
        return;
      }
      setPoslano({ email: d.email, povezava: d.povezava });
      if (!obstojeci) { setVSkupine([]); setVVseSkupine(true); }
      setKopirano(false);
      setVabilo(true);
      setVIme("");
      setVEmail("");
      nalozi();
    } catch {
      setVNapaka("Napaka pri povezavi.");
    } finally {
      setShranjujem(false);
    }
  };

  const nalozi = async () => {
    setLoading(true);
    try {
      const d = await fetch("/api/admin/admini").then((r) => r.json());
      setAdmini(d.admini || []);
    } catch {
      /* noop */
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    nalozi();
  }, []);

  const dodaj = async () => {
    setShranjujem(true);
    setNapaka("");
    try {
      const res = await fetch("/api/admin/admini", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ime, email, geslo, vloga, pravice: novePravice }),
      });
      const d = await res.json();
      if (!res.ok) {
        setNapaka(d.error || "Napaka pri dodajanju.");
      } else {
        setIme("");
        setEmail("");
        setGeslo("");
        setVloga("zaposleni");
        setNovePravice(PRIVZETE_ZAPOSLENI);
        setOdprt(false);
        nalozi();
      }
    } catch {
      setNapaka("Napaka pri povezavi.");
    } finally {
      setShranjujem(false);
    }
  };

  const [gesloZa, setGesloZa] = useState<Admin | null>(null);
  const [novoGeslo, setNovoGeslo] = useState("");
  const [gesloNapaka, setGesloNapaka] = useState("");
  const [gesloShranjeno, setGesloShranjeno] = useState(false);

  const zamenjajGeslo = async () => {
    if (!gesloZa) return;
    setGesloNapaka("");
    setShranjujem(true);
    try {
      const res = await fetch("/api/admin/admini", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: gesloZa.id, geslo: novoGeslo }),
      });
      const d = await res.json();
      if (!res.ok) setGesloNapaka(d.error || "Napaka.");
      else {
        setGesloShranjeno(true);
        setTimeout(() => {
          setGesloZa(null);
          setNovoGeslo("");
          setGesloShranjeno(false);
        }, 1500);
      }
    } catch {
      setGesloNapaka("Napaka pri povezavi.");
    } finally {
      setShranjujem(false);
    }
  };

  const izbrisi = async (a: Admin) => {
    if (!confirm(`Izbrišem uporabnika ${a.ime} (${a.email})?`)) return;
    try {
      const res = await fetch(`/api/admin/admini?id=${a.id}`, { method: "DELETE" });
      const d = await res.json();
      if (!res.ok) alert(d.error || "Napaka pri brisanju.");
      else nalozi();
    } catch {
      alert("Napaka pri povezavi.");
    }
  };

  const I =
    "w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-brand-orange outline-none text-sm";

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-brand-navy flex items-center gap-2">
            <Users size={26} className="text-brand-orange" /> Uporabniki
          </h1>
          <p className="text-sm text-slate-600 mt-1">Uporabniki z dostopom do CMS-ja.</p>
        </div>
        <div className="flex flex-wrap gap-2">
        <button
          onClick={() => {
            setVabilo((v) => !v);
            setPoslano(null);
            setVNapaka("");
            setOdprt(false);
          }}
          className="inline-flex items-center gap-2 bg-brand-orange text-white px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap"
        >
          {vabilo ? <X size={16} /> : <UserPlus size={16} />}
          {vabilo ? "Zapri" : "Dodaj osebo"}
        </button>
        <button
          onClick={() => {
            setOdprt((v) => !v);
            setNapaka("");
            setVabilo(false);
          }}
          title="Za osebo brez e-pošte: geslo vpišeš sam in ji ga sporočiš"
          className="inline-flex items-center gap-2 border border-slate-200 bg-white text-slate-600 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap"
        >
          {odprt ? <X size={16} /> : <KeyRound size={16} />}
          {odprt ? "Prekliči" : "Dodaj z geslom"}
        </button>
        </div>
      </div>

      {/* Vabilo učitelju */}
      {vabilo && (
        <div className="bg-white rounded-2xl border border-orange-200 p-4 sm:p-5 mb-5">
          {poslano ? (
            <div>
              <h2 className="text-lg font-bold text-brand-navy mb-1 flex items-center gap-2"><Check size={18} className="text-emerald-600" /> Vabilo poslano</h2>
              <p className="text-sm text-slate-600 mb-3">
                Na <strong>{poslano.email}</strong> smo poslali e-mail s povezavo, kjer si oseba sama izbere geslo.
                Učitelja potem v Prisotnost → Skupine in učitelji dodeli skupinam.
                Če e-maila ne najde, ji povezavo pošlji še po SMS ali WhatsAppu (velja 7 dni):
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input readOnly value={poslano.povezava} onFocus={(e) => e.target.select()} className={`${I} bg-slate-50 font-mono text-xs`} />
                <button
                  onClick={() => { navigator.clipboard?.writeText(poslano.povezava); setKopirano(true); }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-bold text-brand-navy whitespace-nowrap"
                >
                  <Copy size={14} /> {kopirano ? "Kopirano ✓" : "Kopiraj povezavo"}
                </button>
              </div>
              <button onClick={() => setPoslano(null)} className="mt-4 text-sm font-bold text-emerald-700 underline underline-offset-2">Dodaj še eno osebo</button>
            </div>
          ) : (
            <div>
              <h2 className="text-lg font-bold text-brand-navy mb-1">Dodaj osebo</h2>
              <p className="text-sm text-slate-600 mb-4">Vpiši ime in e-naslov ter označi, kaj oseba vidi. Dobi e-mail s povezavo, kjer si sama izbere geslo.</p>
              <div className="text-xs font-bold text-slate-600 mb-1.5">1. Kdo je</div>
              <div className="grid sm:grid-cols-2 gap-2">
                <input value={vIme} onChange={(e) => setVIme(e.target.value)} className={I} placeholder="Ime in priimek" />
                <input type="email" value={vEmail} onChange={(e) => setVEmail(e.target.value)} className={I} placeholder="oseba@email.si" />
              </div>
              <div className="text-xs font-bold text-slate-600 mt-4 mb-1.5">2. Kaj vidi</div>
              <div className="flex flex-wrap gap-1.5">
                {([
                  ["ucitelj", "Učitelj", "Samo svoje skupine in prisotnost (na telefonu)"],
                  ["zaposleni", "Izbrani razdelki", "Ti označiš, kaj vidi"],
                  ["admin", "Admin", "Vse, tudi uporabnike"],
                ] as const).map(([k, naziv, opis]) => (
                  <label key={k} title={opis} className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[13px] cursor-pointer ${vVloga === k ? "border-brand-orange bg-orange-50 font-bold text-brand-navy" : "border-slate-200 font-semibold text-slate-600"}`}>
                    <input type="radio" name="vloga-vabilo" checked={vVloga === k} onChange={() => setVVloga(k)} className="h-3.5 w-3.5 accent-brand-orange" />
                    {naziv}
                    <span className="hidden text-[11px] font-normal text-slate-500 sm:inline">· {opis}</span>
                  </label>
                ))}
              </div>
              {vVloga === "zaposleni" && (
                <div className="mt-3">
                  <div className="text-xs text-slate-600 mb-1.5">Označi, kaj oseba vidi v meniju:</div>
                  <IzbiraPravic izbrane={vPravice} nastavi={setVPravice} />
                </div>
              )}
              {(vVloga === "ucitelj" || (vVloga === "zaposleni" && vPravice.includes("prisotnost"))) && (
                <div className="mt-3">
                  <IzbiraSkupin vse={vVseSkupine} nastaviVse={setVVseSkupine} izbrane={vSkupine} nastavi={setVSkupine} ucitelj={vVloga === "ucitelj"} />
                </div>
              )}
              {vVloga === "admin" && (
                <p className="mt-3 text-xs text-slate-600 bg-orange-50/60 border border-orange-200 rounded-lg p-3">
                  Admin vidi vse razdelke in lahko dodaja ter briše uporabnike.
                </p>
              )}
              {vNapaka && <div className="bg-red-50 text-red-700 p-3 rounded-lg text-sm mt-3">{vNapaka}</div>}
              <button
                onClick={() => povabi()}
                disabled={shranjujem || !vIme.trim() || !vEmail.trim() || (vVloga === "zaposleni" && vPravice.length === 0)}
                className="mt-4 inline-flex items-center justify-center gap-2 bg-brand-orange text-white px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50"
              >
                {shranjujem ? <><Loader2 size={16} className="animate-spin" /> Pošiljam…</> : <><Send size={16} /> Pošlji vabilo</>}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Obrazec za dodajanje */}
      {odprt && (
        <div className="bg-white rounded-2xl border border-slate-200/70 p-6 mb-6">
          <h2 className="text-lg font-bold text-brand-navy mb-1">Dodaj z geslom</h2>
          <p className="text-sm text-slate-500 mb-4">Za osebo brez e-pošte: geslo vpišeš ti in ji ga sporočiš sama.</p>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Ime in priimek</label>
              <input value={ime} onChange={(e) => setIme(e.target.value)} className={I} placeholder="Zoja Novak" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Email</label>
              <input value={email} onChange={(e) => setEmail(e.target.value)} className={I} placeholder="zoja@alpskasola.com" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Geslo</label>
              <input value={geslo} onChange={(e) => setGeslo(e.target.value)} className={I} placeholder="vsaj 6 znakov" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Vloga</label>
              <select value={vloga} onChange={(e) => setVloga(e.target.value)} className={`${I} bg-white`}>
                <option value="zaposleni">Zaposleni</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>

          {vloga !== "admin" && (
            <div className="mt-5">
              <div className="text-xs font-bold text-slate-600 mb-2">Kaj sme videti</div>
              <IzbiraPravic izbrane={novePravice} nastavi={setNovePravice} />
            </div>
          )}
          {vloga === "admin" && (
            <p className="mt-5 text-xs text-slate-500 bg-orange-50/60 border border-orange-200 rounded-lg p-3">
              Skrbnik vidi vse razdelke in lahko ureja uporabnike.
            </p>
          )}

          {napaka && (
            <div className="bg-red-50 text-red-700 p-3 rounded-lg text-sm mt-4">{napaka}</div>
          )}

          <button
            onClick={dodaj}
            disabled={shranjujem}
            className="mt-4 inline-flex items-center justify-center gap-2 bg-brand-navy text-white px-5 py-2.5 rounded-xl font-bold disabled:opacity-50"
          >
            {shranjujem ? <><Loader2 size={16} className="animate-spin" /> Dodajam…</> : <><Check size={16} /> Dodaj uporabnika</>}
          </button>
        </div>
      )}

      {/* Tabela */}
      <div className="bg-white rounded-2xl border border-slate-200/70 overflow-hidden">
        {loading ? (
          <div className="py-16 text-center">
            <Loader2 size={32} className="animate-spin text-brand-orange mx-auto" />
          </div>
        ) : (
          <>
          {/* Telefon: kartice */}
          <ul className="md:hidden divide-y divide-slate-100">
            {admini.map((a) => (
              <li key={a.id} className="p-4">
                <div className="flex items-start justify-between gap-2 mb-1">
                  <span className="font-bold text-brand-navy">{a.ime}</span>
                  <span
                    className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full ${ZNACKA[a.vloga] || ZNACKA.zaposleni}`}
                  >
                    {IME_VLOGE[a.vloga] || "ZAPOSLENI"}
                  </span>
                </div>
                <div className="text-xs text-slate-500 break-all">{a.email}</div>
                {a.vloga === "zaposleni" && (
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {razcleni(a.pravice).length === 0
                      ? "brez razdelkov"
                      : `${razcleni(a.pravice).length} razdelkov`}
                  </div>
                )}
                <div className="flex items-center gap-3 mt-3">
                  <button
                    onClick={() => setUrejam(a)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-brand-navy border border-slate-200 rounded-lg px-3 py-2"
                  >
                    <Pencil size={14} /> Uredi
                  </button>
                  <button
                    onClick={() => {
                      setGesloZa(a);
                      setNovoGeslo("");
                      setGesloNapaka("");
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-brand-navy border border-slate-200 rounded-lg px-3 py-2"
                  >
                    <KeyRound size={14} /> Geslo
                  </button>
                  <button
                    onClick={() => povabi(a)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-brand-navy border border-slate-200 rounded-lg px-3 py-2"
                  >
                    <Send size={14} /> Vabilo
                  </button>
                  <button
                    onClick={() => izbrisi(a)}
                    className="ml-auto p-2 text-slate-400 hover:text-red-600"
                    aria-label="Izbriši"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          {/* Računalnik: tabela */}
          <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-bold text-slate-500 uppercase tracking-wide border-b border-slate-100">
                <th className="px-6 py-3">Ime</th>
                <th className="px-6 py-3">Email</th>
                <th className="px-6 py-3">Vloga</th>
                <th className="px-6 py-3">Ustvarjeno</th>
                <th className="px-6 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {admini.map((a) => (
                <tr key={a.id}>
                  <td className="px-6 py-3.5 font-semibold text-brand-navy">{a.ime}</td>
                  <td className="px-6 py-3.5 text-slate-600">{a.email}</td>
                  <td className="px-6 py-3.5">
                    <span
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${ZNACKA[a.vloga] || ZNACKA.zaposleni}`}
                    >
                      {IME_VLOGE[a.vloga] || "ZAPOSLENI"}
                    </span>
                    {a.vloga === "zaposleni" && (
                      <div className="text-[11px] text-slate-400 mt-1">
                        {razcleni(a.pravice).length === 0
                          ? "brez razdelkov"
                          : `${razcleni(a.pravice).length} razdelkov`}
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-3.5 text-slate-500">
                    {a.ustvarjeno ? new Date(a.ustvarjeno).toLocaleDateString("sl-SI") : ""}
                  </td>
                  <td className="px-6 py-3.5 text-right whitespace-nowrap">
                    <button
                      onClick={() => setUrejam(a)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-brand-orange transition-colors mr-4"
                    >
                      <Pencil size={14} /> Uredi
                    </button>
                    <button
                      onClick={() => {
                        setGesloZa(a);
                        setNovoGeslo("");
                        setGesloNapaka("");
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-brand-orange transition-colors mr-4"
                    >
                      <KeyRound size={14} /> Zamenjaj geslo
                    </button>
                    <button
                      onClick={() => povabi(a)}
                      title="Pošlje e-mail s povezavo, kjer si uporabnik sam nastavi geslo"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-brand-orange transition-colors mr-4"
                    >
                      <Send size={14} /> Pošlji vabilo
                    </button>
                    <button
                      onClick={() => izbrisi(a)}
                      className="text-slate-400 hover:text-red-600 transition-colors"
                      aria-label="Izbriši"
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          </>
        )}
      </div>

      {urejam && (
        <UrediModal
          admin={urejam}
          onClose={() => setUrejam(null)}
          onShranjeno={() => {
            setUrejam(null);
            nalozi();
          }}
        />
      )}

      {/* Modal: zamenjaj geslo */}
      {gesloZa && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setGesloZa(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl w-full max-w-md p-6"
          >
            <h2 className="text-lg font-extrabold text-brand-navy mb-1 flex items-center gap-2">
              <KeyRound size={18} className="text-brand-orange" /> Zamenjaj geslo
            </h2>
            <p className="text-sm text-slate-500 mb-4">
              {gesloZa.ime} · {gesloZa.email}
            </p>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Novo geslo (vsaj 6 znakov)</label>
            <input
              type="text"
              value={novoGeslo}
              onChange={(e) => setNovoGeslo(e.target.value)}
              className={I}
              autoFocus
            />
            {gesloNapaka && (
              <div className="bg-red-50 text-red-700 p-3 rounded-lg text-sm mt-3">{gesloNapaka}</div>
            )}
            <div className="flex gap-2 mt-4">
              <button
                onClick={zamenjajGeslo}
                disabled={shranjujem || novoGeslo.length < 6}
                className="flex-1 inline-flex items-center justify-center gap-2 bg-brand-orange text-white px-5 py-2.5 rounded-xl font-bold disabled:opacity-50"
              >
                {shranjujem ? <Loader2 size={16} className="animate-spin" /> : gesloShranjeno ? <Check size={16} /> : <KeyRound size={16} />}
                {gesloShranjeno ? "Shranjeno!" : "Shrani geslo"}
              </button>
              <button
                onClick={() => setGesloZa(null)}
                className="px-5 py-2.5 rounded-xl font-bold text-slate-600 border border-slate-200"
              >
                Prekliči
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function IzbiraPravic({
  izbrane,
  nastavi,
}: {
  izbrane: string[];
  nastavi: (p: string[]) => void;
}) {
  const preklopi = (k: string) =>
    nastavi(izbrane.includes(k) ? izbrane.filter((x) => x !== k) : [...izbrane, k]);

  // Kompaktno: skupina v eni vrstici, razdelki kot majhni gumbi s kljukico
  return (
    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
      {Object.entries(PO_SKUPINAH).map(([skupina, razdelki]) => (
        <div key={skupina} className="flex flex-col gap-1.5 px-3 py-2 sm:flex-row sm:items-center">
          <div className="w-36 shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-400">{skupina}</div>
          <div className="flex flex-wrap gap-1.5">
            {razdelki.map((r) => {
              const da = izbrane.includes(r.kljuc);
              return (
                <label
                  key={r.kljuc}
                  title={r.opis}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-[12px] font-semibold ${
                    da ? "border-brand-orange bg-orange-50 text-brand-navy" : "border-slate-200 text-slate-600 hover:border-slate-300"
                  }`}
                >
                  <input type="checkbox" checked={da} onChange={() => preklopi(r.kljuc)} className="h-3.5 w-3.5 accent-brand-orange" />
                  {r.naziv}
                </label>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// Katere skupine vidi oseba v Prisotnosti
type SkupinaIzbira = { id: number; naziv: string; program_slug: string; program_naziv: string; st_otrok: number };
function IzbiraSkupin({
  vse, nastaviVse, izbrane, nastavi, ucitelj,
}: {
  vse: boolean; nastaviVse: (v: boolean) => void; izbrane: number[]; nastavi: (v: number[]) => void; ucitelj: boolean;
}) {
  const [skupine, setSkupine] = useState<SkupinaIzbira[] | null>(null);
  const [q, setQ] = useState("");
  useEffect(() => {
    fetch("/api/admin/skupine-dostop", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setSkupine(d.skupine || []))
      .catch(() => setSkupine([]));
  }, []);
  const samoIzbrane = ucitelj || !vse;
  const iskanje = q.trim().toLowerCase();
  const prikazane = (skupine || []).filter((x) => !iskanje || `${x.naziv} ${x.program_naziv}`.toLowerCase().includes(iskanje));
  const poProgramih = prikazane.reduce((m: Record<string, SkupinaIzbira[]>, x) => ((m[x.program_naziv] ||= []).push(x), m), {});
  const preklopi = (id: number) => nastavi(izbrane.includes(id) ? izbrane.filter((x) => x !== id) : [...izbrane, id]);

  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="text-xs font-bold text-slate-600">Skupine v Prisotnosti</span>
        {!ucitelj && (
          <span className="flex gap-1">
            {([[true, "Vse skupine"], [false, "Samo izbrane"]] as const).map(([v, l]) => (
              <button key={String(v)} type="button" onClick={() => nastaviVse(v)}
                className={`rounded-md border px-2 py-1 text-[12px] font-semibold ${vse === v ? "border-brand-orange bg-orange-50 text-brand-navy" : "border-slate-200 text-slate-600"}`}>
                {l}
              </button>
            ))}
          </span>
        )}
        {samoIzbrane && <span className="text-[11px] text-slate-500">Izbranih: {izbrane.length}</span>}
      </div>
      {samoIzbrane && (
        <div className="mt-2">
          {skupine === null ? (
            <Loader2 size={16} className="animate-spin text-brand-orange" />
          ) : skupine.length === 0 ? (
            <p className="text-[12px] text-slate-500">Še ni skupin. Zoja jih naredi v Prisotnost → Skupine in učitelji.</p>
          ) : (
            <>
              {skupine.length > 8 && (
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Išči skupino …"
                  className="mb-2 w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-[13px] outline-none focus:border-brand-orange" />
              )}
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {Object.entries(poProgramih).map(([program, seznam]) => (
                  <div key={program}>
                    <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">{program}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {seznam.map((x) => {
                        const da = izbrane.includes(x.id);
                        return (
                          <label key={x.id} className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-[12px] font-semibold ${da ? "border-brand-orange bg-orange-50 text-brand-navy" : "border-slate-200 text-slate-600"}`}>
                            <input type="checkbox" checked={da} onChange={() => preklopi(x.id)} className="h-3.5 w-3.5 accent-brand-orange" />
                            {x.naziv} <span className="font-normal text-slate-400">{x.st_otrok}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      <p className="mt-2 text-[11px] text-slate-500">Pri izbranih skupinah vidi otroke ter ime, telefon in e-pošto staršev (gumb Pokliči).</p>
    </div>
  );
}

function UrediModal({
  admin,
  onClose,
  onShranjeno,
}: {
  admin: Admin;
  onClose: () => void;
  onShranjeno: () => void;
}) {
  const [ime, setIme] = useState(admin.ime);
  const [email, setEmail] = useState(admin.email);
  const [vloga, setVloga] = useState(admin.vloga);
  const [pravice, setPravice] = useState<string[]>(razcleni(admin.pravice));
  const [vseSkupine, setVseSkupine] = useState(true);
  const [skupine, setSkupine] = useState<number[]>([]);
  const [skupineNalozene, setSkupineNalozene] = useState(false);
  useEffect(() => {
    fetch(`/api/admin/skupine-dostop?admin=${admin.id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setVseSkupine(d.vse_skupine !== false);
        setSkupine(d.termin_ids || []);
        setSkupineNalozene(true);
      })
      .catch(() => {});
  }, [admin.id]);
  const [shranjujem, setShranjujem] = useState(false);
  const [napaka, setNapaka] = useState("");

  const I =
    "w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-brand-orange outline-none text-sm";

  const shrani = async () => {
    setShranjujem(true);
    setNapaka("");
    try {
      const res = await fetch("/api/admin/admini", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: admin.id, ime, email, vloga, pravice }),
      });
      const d = await res.json();
      if (!res.ok) return setNapaka(d.error || "Napaka pri shranjevanju.");
      if (skupineNalozene && (vloga === "ucitelj" || (vloga === "zaposleni" && pravice.includes("prisotnost")))) {
        await fetch("/api/admin/skupine-dostop", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ admin_id: admin.id, vse_skupine: vloga === "ucitelj" ? false : vseSkupine, termin_ids: skupine }),
        });
      }
      onShranjeno();
    } catch {
      setNapaka("Napaka pri povezavi.");
    } finally {
      setShranjujem(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl w-full max-w-2xl p-6 my-8"
      >
        <div className="flex items-start justify-between mb-5">
          <h2 className="text-lg font-extrabold text-brand-navy">Uredi uporabnika</h2>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X size={18} />
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 mb-5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Ime in priimek</label>
            <input value={ime} onChange={(e) => setIme(e.target.value)} className={I} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Email</label>
            <input value={email} onChange={(e) => setEmail(e.target.value)} className={I} />
          </div>
        </div>

        <div className="mb-5">
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">Vloga</label>
          <div className="grid sm:grid-cols-3 gap-2">
            {[
              ["ucitelj", "Učitelj", "Vidi samo svoje skupine (prisotnost)"],
              ["zaposleni", "Zaposleni", "Vidi samo, kar mu dodeliš"],
              ["admin", "Skrbnik", "Vidi vse in ureja uporabnike"],
            ].map(([v, l, o]) => (
              <button
                key={v}
                type="button"
                onClick={() => setVloga(v)}
                className={`text-left rounded-xl border-2 px-4 py-3 ${
                  vloga === v ? "border-brand-orange bg-orange-50/60" : "border-slate-200 hover:border-slate-300"
                }`}
              >
                <div className="text-sm font-bold text-brand-navy flex items-center gap-1.5">
                  {v === "admin" && <ShieldCheck size={14} className="text-brand-orange" />}
                  {l}
                </div>
                <div className="text-[11px] text-slate-500">{o}</div>
              </button>
            ))}
          </div>
        </div>

        {vloga === "ucitelj" ? (
          <div className="mb-5">
            <IzbiraSkupin vse={false} nastaviVse={() => {}} izbrane={skupine} nastavi={setSkupine} ucitelj />
          </div>
        ) : vloga === "admin" ? (
          <p className="text-xs text-slate-500 bg-orange-50/60 border border-orange-200 rounded-lg p-3 mb-5">
            Skrbnik vidi vse razdelke, zato posebnih pravic ni treba nastavljati.
          </p>
        ) : (
          <div className="mb-5">
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs font-bold text-slate-600">Kaj sme videti</div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPravice(RAZDELKI.map((r) => r.kljuc))}
                  className="text-[11px] font-bold text-brand-orange hover:underline"
                >
                  Označi vse
                </button>
                <button
                  type="button"
                  onClick={() => setPravice([])}
                  className="text-[11px] font-bold text-slate-400 hover:underline"
                >
                  Počisti
                </button>
              </div>
            </div>
            <IzbiraPravic izbrane={pravice} nastavi={setPravice} />
            {pravice.includes("prisotnost") && (
              <div className="mt-3">
                <IzbiraSkupin vse={vseSkupine} nastaviVse={setVseSkupine} izbrane={skupine} nastavi={setSkupine} ucitelj={false} />
              </div>
            )}
          </div>
        )}

        {napaka && <div className="bg-red-50 text-red-700 p-3 rounded-lg text-sm mb-4">{napaka}</div>}

        <div className="flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 bg-white text-brand-navy px-4 py-2.5 rounded-lg text-sm font-semibold border border-slate-200"
          >
            Prekliči
          </button>
          <button
            onClick={shrani}
            disabled={shranjujem}
            className="flex-1 bg-brand-orange text-white px-4 py-2.5 rounded-lg text-sm font-bold disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            {shranjujem ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
            Shrani
          </button>
        </div>
      </div>
    </div>
  );
}
