import { NextRequest, NextResponse } from "next/server";
import { sql } from "@vercel/postgres";
import { tabeleStatistike, jeBot, naprava, obiskovalec, ipIzGlav, vir } from "@/lib/statistika";

// POST {p: pot, r: referrer, u: utm_source} — zabeleži ogled strani (brez piškotkov)
// POST {e: dogodek, d: disc, m: proga, v: vrednost} — dogodek v igri ALPI
export const dynamic = "force-dynamic";

const DOGODKI = ["odprl", "zacel", "cilj", "shranil"];

export async function POST(req: NextRequest) {
  try {
    const ua = req.headers.get("user-agent") || "";
    if (jeBot(ua)) return new NextResponse(null, { status: 204 });
    let b: any = {};
    try { b = JSON.parse(await req.text()); } catch { return new NextResponse(null, { status: 204 }); }
    await tabeleStatistike();
    const ob = obiskovalec(ipIzGlav(req.headers), ua);
    const nap = naprava(ua);

    if (typeof b.e === "string") {
      if (!DOGODKI.includes(b.e)) return new NextResponse(null, { status: 204 });
      const d = typeof b.d === "string" ? b.d.slice(0, 10) : null;
      const m = typeof b.m === "string" ? b.m.slice(0, 10) : null;
      const v = Number.isFinite(Number(b.v)) ? Number(b.v) : null;
      await sql`INSERT INTO igra_dogodki (obiskovalec, dogodek, disc, proga, vrednost, naprava) VALUES (${ob}, ${b.e}, ${d}, ${m}, ${v}, ${nap});`;
      return new NextResponse(null, { status: 204 });
    }

    const pot = String(b.p || "/").split("?")[0].slice(0, 120);
    if (!pot.startsWith("/") || pot.startsWith("/admin") || pot.startsWith("/api")) return new NextResponse(null, { status: 204 });
    const v = vir(String(b.r || ""), String(b.u || ""), req.headers.get("host") || "");
    await sql`INSERT INTO obiski (obiskovalec, pot, vir, naprava) VALUES (${ob}, ${pot}, ${v}, ${nap});`;
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    console.error("obisk", e);
    return new NextResponse(null, { status: 204 });
  }
}
