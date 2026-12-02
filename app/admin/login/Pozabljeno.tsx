"use client";

// »Pozabil si geslo?« — na e-naslov pošlje povezavo za novo geslo
import { useState } from "react";
import { Loader2 } from "lucide-react";

export default function Pozabljeno({ privzetiEmail }: { privzetiEmail: string }) {
  const [odprto, setOdprto] = useState(false);
  const [email, setEmail] = useState("");
  const [posiljam, setPosiljam] = useState(false);
  const [poslano, setPoslano] = useState(false);

  const poslji = async (e: React.FormEvent) => {
    e.preventDefault();
    setPosiljam(true);
    try {
      await fetch("/api/geslo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pozabljeno: true, email }),
      });
      setPoslano(true);
    } finally {
      setPosiljam(false);
    }
  };

  if (!odprto)
    return (
      <p className="mt-6 text-center text-sm text-slate-500">
        <button onClick={() => { setEmail(privzetiEmail); setOdprto(true); }} className="font-semibold text-brand-navy underline underline-offset-2">
          Pozabil si geslo?
        </button>
      </p>
    );

  return (
    <div className="mt-6 rounded-2xl border border-slate-200/70 bg-white p-5">
      {poslano ? (
        <p className="text-sm text-slate-700">Če ta e-naslov obstaja, smo nanj poslali povezavo za novo geslo. Preveri e-pošto (tudi mapo Vsiljena pošta).</p>
      ) : (
        <form onSubmit={poslji} className="space-y-3">
          <p className="text-sm font-semibold text-brand-navy">Vpiši e-naslov in poslali ti bomo povezavo za novo geslo.</p>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tvoj@email.si" className="w-full rounded-lg border border-slate-200 px-4 py-3 text-sm outline-none focus:border-brand-orange" />
          <button type="submit" disabled={posiljam} className="flex w-full items-center justify-center rounded-lg bg-brand-navy py-3 text-sm font-bold text-white disabled:opacity-50">
            {posiljam ? <Loader2 size={16} className="animate-spin" /> : "Pošlji povezavo"}
          </button>
        </form>
      )}
    </div>
  );
}
