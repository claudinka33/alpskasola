"use client";

// Učitelj (ali uporabnik, ki je pozabil geslo) si prek povezave iz e-maila nastavi geslo.
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, AlertCircle, CheckCircle2, Eye, EyeOff } from "lucide-react";

function Obrazec() {
  const z = useSearchParams().get("z") || "";
  const [stanje, setStanje] = useState<{ veljaven: boolean; ime?: string; email?: string } | null>(null);
  const [geslo, setGeslo] = useState("");
  const [ponovi, setPonovi] = useState("");
  const [vidno, setVidno] = useState(false);
  const [napaka, setNapaka] = useState("");
  const [posiljam, setPosiljam] = useState(false);
  const [uspeh, setUspeh] = useState(false);

  useEffect(() => {
    fetch(`/api/geslo?z=${encodeURIComponent(z)}`)
      .then((r) => r.json())
      .then(setStanje)
      .catch(() => setStanje({ veljaven: false }));
  }, [z]);

  const shrani = async (e: React.FormEvent) => {
    e.preventDefault();
    setNapaka("");
    if (geslo.length < 6) return setNapaka("Geslo naj ima vsaj 6 znakov.");
    if (geslo !== ponovi) return setNapaka("Gesli se ne ujemata.");
    setPosiljam(true);
    try {
      const r = await fetch("/api/geslo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ z, geslo }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setNapaka(d.error || "Gesla ni bilo mogoče shraniti.");
      setUspeh(true);
      setTimeout(() => (window.location.href = "/admin"), 1200);
    } catch {
      setNapaka("Napaka pri povezavi. Poskusi znova.");
    } finally {
      setPosiljam(false);
    }
  };

  const vnos = "w-full rounded-xl border border-slate-200 px-4 py-3.5 text-base outline-none focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/20";

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <img src="/alpska-logo-t.png" alt="Alpska šola" className="mx-auto h-14 w-auto" />
        </div>
        <div className="rounded-2xl border border-slate-200/70 bg-white p-6 shadow-xl shadow-brand-navy/5">
          {!stanje ? (
            <div className="py-8 text-center"><Loader2 className="mx-auto animate-spin text-brand-orange" /></div>
          ) : uspeh ? (
            <div className="py-6 text-center">
              <CheckCircle2 size={44} className="mx-auto mb-3 text-green-600" />
              <h1 className="text-xl font-extrabold text-brand-navy">Geslo je nastavljeno!</h1>
              <p className="mt-1 text-sm text-slate-600">Prijavljam te …</p>
            </div>
          ) : !stanje.veljaven ? (
            <div className="py-4 text-center">
              <AlertCircle size={40} className="mx-auto mb-3 text-amber-500" />
              <h1 className="text-lg font-extrabold text-brand-navy">Povezava ni več veljavna</h1>
              <p className="mt-2 text-sm text-slate-600">
                Povezava je že bila uporabljena ali je potekla. Na strani za prijavo klikni »Pozabil si geslo?« ali prosi Alpsko šolo za novo vabilo.
              </p>
              <a href="/admin/login" className="mt-5 inline-block rounded-xl bg-brand-navy px-5 py-3 text-sm font-bold text-white">Na prijavo</a>
            </div>
          ) : (
            <form onSubmit={shrani} className="space-y-4">
              <div>
                <h1 className="text-xl font-extrabold text-brand-navy">Živijo, {stanje.ime} 👋</h1>
                <p className="mt-1 text-sm text-slate-600">Izberi si geslo. Z njim in e-naslovom <strong>{stanje.email}</strong> se boš prijavljal.</p>
              </div>
              <div className="relative">
                <input type={vidno ? "text" : "password"} value={geslo} onChange={(e) => setGeslo(e.target.value)} placeholder="Novo geslo (vsaj 6 znakov)" autoComplete="new-password" className={vnos} autoFocus />
                <button type="button" onClick={() => setVidno(!vidno)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400" aria-label={vidno ? "Skrij geslo" : "Pokaži geslo"}>
                  {vidno ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <input type={vidno ? "text" : "password"} value={ponovi} onChange={(e) => setPonovi(e.target.value)} placeholder="Ponovi geslo" autoComplete="new-password" className={vnos} />
              {napaka && <div className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={16} className="mt-0.5 shrink-0" />{napaka}</div>}
              <button type="submit" disabled={posiljam} className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-orange py-4 text-base font-bold text-white disabled:opacity-50">
                {posiljam ? <Loader2 size={18} className="animate-spin" /> : "Shrani geslo in se prijavi"}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}

export default function NastaviGesloStran() {
  return (
    <Suspense fallback={null}>
      <Obrazec />
    </Suspense>
  );
}
