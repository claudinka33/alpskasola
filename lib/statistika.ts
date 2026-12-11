// lib/statistika.ts — lastno beleženje obiskov (brez piškotkov, anonimno).
// Obiskovalec = zgoščena vrednost IP + brskalnik + dan, zato ga ne moremo slediti čez dneve.
import { sql } from "@vercel/postgres";
import { createHash } from "crypto";

let pripravljeno = false;
export async function tabeleStatistike() {
  if (pripravljeno) return;
  await sql`
    CREATE TABLE IF NOT EXISTS obiski (
      id BIGSERIAL PRIMARY KEY,
      cas TIMESTAMPTZ NOT NULL DEFAULT now(),
      dan DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Ljubljana')::date,
      obiskovalec TEXT NOT NULL,
      pot TEXT NOT NULL,
      vir TEXT NOT NULL,
      naprava TEXT NOT NULL
    );`;
  await sql`CREATE INDEX IF NOT EXISTS obiski_dan ON obiski (dan);`;
  await sql`
    CREATE TABLE IF NOT EXISTS igra_dogodki (
      id BIGSERIAL PRIMARY KEY,
      cas TIMESTAMPTZ NOT NULL DEFAULT now(),
      dan DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Europe/Ljubljana')::date,
      obiskovalec TEXT NOT NULL,
      dogodek TEXT NOT NULL,
      disc TEXT,
      proga TEXT,
      vrednost DOUBLE PRECISION,
      naprava TEXT NOT NULL
    );`;
  await sql`CREATE INDEX IF NOT EXISTS igra_dogodki_dan ON igra_dogodki (dan);`;
  pripravljeno = true;
}

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|vercel|monitor|curl|wget|python/i;
export const jeBot = (ua: string) => !ua || BOT.test(ua);

export function naprava(ua: string) {
  if (/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)) return "tablica";
  if (/Mobi|iPhone|Android/i.test(ua)) return "telefon";
  return "racunalnik";
}

export function obiskovalec(ip: string, ua: string) {
  const dan = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Ljubljana" });
  const sol = process.env.JWT_SECRET || "alpska-sola";
  return createHash("sha256").update(`${sol}|${dan}|${ip}|${ua}`).digest("hex").slice(0, 20);
}

export function ipIzGlav(h: Headers) {
  return (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "";
}

// Vir obiska iz utm_source ali iz strani, s katere je prišel
export function vir(ref: string, utm: string, gost: string) {
  const u = utm.trim().toLowerCase();
  if (u) {
    if (u.includes("facebook") || u === "fb") return "Facebook";
    if (u.includes("instagram") || u === "ig") return "Instagram";
    if (u.includes("google")) return "Google oglasi";
    if (u.includes("mail") || u.includes("novic")) return "E-mail";
    return u.slice(0, 30);
  }
  let h = "";
  try { h = new URL(ref).hostname.replace(/^www\./, "").toLowerCase(); } catch { return "Direktno"; }
  if (!h) return "Direktno";
  if (h === gost.replace(/^www\./, "") || h.endsWith("alpskasola.com")) return "Interno";
  if (h.includes("google")) return "Google";
  if (h.includes("facebook") || h === "fb.me" || h === "l.facebook.com") return "Facebook";
  if (h.includes("instagram")) return "Instagram";
  if (h.includes("chatgpt") || h.includes("openai")) return "ChatGPT";
  if (h.includes("bing")) return "Bing";
  if (h.includes("youtube")) return "YouTube";
  if (h.includes("tiktok")) return "TikTok";
  if (h.includes("claude.ai")) return "Claude";
  return h.slice(0, 40);
}
