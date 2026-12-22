// Preverjanje vožnje v igri ALPI na strežniku.
// Strežnik sam izračuna vratca (enako kot igra) in iz sence preveri,
// ali je smučar peljal skozi vsa vratca, ali se čas ujema s posnetkom
// in ali je hitrost fizikalno možna. Ponarejene vožnje se ne shranijo.

type Proga = {
  len: number; net: number; gate: string; gap: [number, number]; off: [number, number];
  w: number; dr: [number, number]; mix?: number; jumps?: number[];
  sbgap?: [number, number]; sboff?: [number, number];
};

const PROGE: Record<string, Proga> = {
  sl: { len: 500, net: 12.6, gate: "sl", gap: [11, 14], off: [0.3, 0.9], w: 4.2, dr: [3.2, 1.0], sbgap: [12, 15], sboff: [0.8, 1.8] },
  gs: { len: 820, net: 18, gate: "panel", gap: [24, 30], off: [1.2, 3.2], w: 6, dr: [5, 1.5], sbgap: [20, 27], sboff: [1.8, 3.8] },
  sg: { len: 1150, net: 22, gate: "panel", gap: [36, 46], off: [4, 8], w: 8, dr: [6, 2.5], mix: 200, jumps: [400, 900] },
  dh: { len: 1500, net: 24, gate: "panel", gap: [45, 60], off: [3.5, 7.5], w: 10, dr: [7, 2.5], mix: 240, jumps: [480, 1150] },
};

const REC = 0.1; // senca: posnetek vsakih 0,1 s
const TOL = 0.6; // igra dovoli 0,25 m; dodatno za medsebojno interpolacijo posnetka
// največji premik v 0,1 s po progah (najhitrejše prave vožnje + rezerva)
const MAXKORAK: Record<string, number> = { sl: 3.0, gs: 3.6, sg: 5.0, dh: 5.4 };

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Vrata = { s: number; lo: number; hi: number };

export function vratca(mode: string, board: boolean): Vrata[] {
  const C = PROGE[mode];
  const sb = board, FIN = C.len;
  const r = rng(20261204 + C.len + (sb ? 7 : 0));
  const sl = C.gate === "sl" && !sb;
  const W6 = sb ? 6 : C.w, gap = sb ? C.sbgap! : C.gap, offR = sb ? C.sboff! : C.off;
  const lim = C.net - W6 - (sl ? 0.8 : 1.6);
  let s = sl ? 36 : 45, side = r() < 0.5 ? -1 : 1, i = 0;
  const out: Vrata[] = [];
  while (s < FIN - (sl ? 22 : 40)) {
    if ((C.jumps || []).some((j) => s > j - 40 && s < j + 95)) { s += 10; continue; }
    const drift = C.mix && Math.floor((s - 45) / C.mix) % 2 === 1
      ? C.dr[0] * Math.sin((Math.floor((s - 45) / C.mix) * C.mix + 45) / 140)
      : C.dr[0] * Math.sin(s / (sl ? 70 : 140)) + C.dr[1] * Math.sin(s / (sl ? 23 : 47));
    const straight = !!C.mix && !sb && Math.floor((s - 45) / C.mix) % 2 === 1;
    let off = straight ? 0.2 + r() * 0.6 : offR[0] + r() * (offR[1] - offR[0]);
    if (sl && i > 3 && r() < 0.14) off += 1 + r();
    const xt = clamp(drift + side * off, -lim, lim), xo = xt + side * W6;
    out.push({ s, lo: Math.min(xt, xo), hi: Math.max(xt, xo) });
    s += gap[0] + r() * (gap[1] - gap[0]); side = -side; i++;
  }
  return out;
}

type Okvir = { x: number; s: number };

function preveriDel(F: Okvir[], mode: string, board: boolean): string | null {
  const C = PROGE[mode];
  if (F.length < 20) return "prekratek posnetek";
  for (let i = 1; i < F.length; i++) {
    const ds = F[i].s - F[i - 1].s, dx = F[i].x - F[i - 1].x;
    if (Math.hypot(ds, dx) > MAXKORAK[mode]) return "nemogoča hitrost";
    if (ds < -3) return "nemogoč posnetek";
  }
  if (F[F.length - 1].s < C.len - 2) return "ni prišel do cilja";
  for (const g of vratca(mode, board)) {
    let ok = false, najden = false;
    for (let i = 0; i < F.length - 1; i++) {
      const a = F[i], b = F[i + 1];
      if (a.s <= g.s && b.s >= g.s) {
        najden = true;
        const f = b.s > a.s ? (g.s - a.s) / (b.s - a.s) : 0;
        const x = a.x + (b.x - a.x) * f;
        if (x >= g.lo - TOL && x <= g.hi + TOL) { ok = true; break; }
      }
    }
    if (!najden || !ok) return "zgrešena vratca";
  }
  return null;
}

/** Vrne null, če je vožnja veljavna, sicer razlog za zavrnitev. */
export function preveriVoznjo(k: string, val: number, senca: { st: number; g: number[] } | null): string | null {
  const m = /^(ski|board)_(sl|gs|sg|dh|kombi)$/.exec(k);
  if (!m) return null; // freestyle in prosta vožnja nimata vratc
  const board = m[1] === "board", mode = m[2];
  if (board && !(mode === "sl" || mode === "gs")) return "neznana proga";
  if (!senca || !Array.isArray(senca.g) || senca.g.length < 40) return "manjka posnetek vožnje";
  const st = senca.st, g = senca.g;
  const okvirji = (od: number, n: number): Okvir[] => {
    const F: Okvir[] = [];
    for (let i = 0; i < n; i++) F.push({ x: g[(od + i) * st] / 100, s: g[(od + i) * st + 1] / 100 });
    return F;
  };
  const n = Math.floor(g.length / st);
  if (mode === "kombi") {
    const n1 = g[0];
    if (!Number.isInteger(n1) || n1 < 20 || n1 >= n - 20) return "napačen posnetek";
    const e1 = preveriDel(okvirji(1, n1), "sl", false);
    if (e1) return "slalom: " + e1;
    const e2 = preveriDel(okvirji(1 + n1, n - 1 - n1), "dh", false);
    if (e2) return "smuk: " + e2;
    const trajanje = (n - 3) * REC;
    if (Math.abs(trajanje - val) > 0.5) return "čas se ne ujema s posnetkom";
    return null;
  }
  const e = preveriDel(okvirji(0, n), mode, board);
  if (e) return e;
  if (Math.abs((n - 1) * REC - val) > 0.35) return "čas se ne ujema s posnetkom";
  return null;
}
