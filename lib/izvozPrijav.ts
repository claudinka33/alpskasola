// Izvoz seznama prijav v Excel (.xlsx) ali PDF (prek okna za tiskanje → »Shrani kot PDF«).
// Uporablja se v brskalniku (Tečajniki, Izvoz). Ničesar ne zapisuje v bazo.

export type PrijavaZaIzvoz = {
  id: number;
  program: string;
  program_naziv?: string | null;
  otrok_ime: string;
  otrok_priimek: string;
  otrok_rojstvo?: string | null;
  otrok_znanje?: string | null;
  starsi_ime: string;
  starsi_priimek: string;
  email: string;
  telefon: string;
  naslov?: string | null;
  posta?: string | null;
  opomba?: string | null;
  opomba_interna?: string | null;
  status: string;
  termin?: string | null;
  oznaka?: string | null;
  dodatno?: Record<string, any> | null;
  ustvarjeno: string;
};

export const STATUS_IME: Record<string, string> = {
  nova: "Nova",
  potrjeno: "Potrjeno",
  placano: "Plačano",
  koncano: "Končano",
  preklicano: "Preklicano",
};

// Skupina/termin, kot ga vidi uporabnik: oznaka skupine, sicer naziv termina
export const skupinaPrijave = (p: { oznaka?: string | null; termin?: string | null }) =>
  (p.oznaka || p.termin || "").trim();

const vstopnaTocka = (p: PrijavaZaIzvoz) => {
  const d = p.dodatno && typeof p.dodatno === "object" ? p.dodatno : {};
  const v = Object.entries(d).find(([k]) => k.toLowerCase().includes("vstopna"))?.[1];
  return v ? String(v) : "";
};

// Ob oddaji se dodatna polja (npr. »Številka igralnice: 5«) zapišejo tudi na začetek opombe.
// Vrne samo opombo, ki jo je napisal starš — brez teh podvojenih vrstic.
export function opombaStarsa(opomba?: string | null, dodatno?: Record<string, any> | null): string {
  const o = (opomba || "").replace(/\r/g, "");
  const d = dodatno && typeof dodatno === "object" ? dodatno : {};
  const vrstice = new Set(Object.entries(d).map(([k, v]) => `${k}: ${String(v ?? "")}`.trim()));
  if (!vrstice.size || !o) return o.trim();
  const deli = o.split("\n");
  let i = 0;
  while (i < deli.length && vrstice.has(deli[i].trim())) i++;
  if (i === 0) return o.trim();
  return deli.slice(i).join("\n").trim();
}

// Dodatna polja prijavnice brez vstopne točke in paketa (ta imata svoje mesto)
export function dodatnaPolja(p: { dodatno?: Record<string, any> | null }): [string, string][] {
  const d = p.dodatno && typeof p.dodatno === "object" ? p.dodatno : {};
  return Object.entries(d)
    .filter(([k]) => !k.toLowerCase().includes("vstopna"))
    .map(([k, v]) => [k, v === true ? "Da" : v === false ? "Ne" : String(v ?? "")] as [string, string]);
}

const datum = (d?: string | null) => (d ? new Date(d).toLocaleDateString("sl-SI") : "");

export function vrsticeZaIzvoz(prijave: PrijavaZaIzvoz[], imenaProgramov: Record<string, string> = {}) {
  // Vsa dodatna polja v izboru — vsaka vrstica dobi iste stolpce v istem vrstnem redu
  const kljuci: string[] = [];
  for (const p of prijave) for (const [k] of dodatnaPolja(p)) if (!kljuci.includes(k)) kljuci.push(k);
  return prijave.map((p) => ({
    ID: p.id,
    Program: p.program_naziv || imenaProgramov[p.program] || p.program,
    "Skupina / termin": skupinaPrijave(p),
    "Otrok ime": p.otrok_ime,
    "Otrok priimek": p.otrok_priimek,
    Rojstvo: datum(p.otrok_rojstvo),
    Znanje: p.otrok_znanje || "",
    "Starš ime": p.starsi_ime,
    "Starš priimek": p.starsi_priimek,
    Email: p.email,
    Telefon: p.telefon,
    Naslov: p.naslov || "",
    "Pošta": p.posta || "",
    "Vstopna točka": vstopnaTocka(p),
    ...(() => {
      const d = Object.fromEntries(dodatnaPolja(p));
      return Object.fromEntries(kljuci.map((k) => [k, d[k] ?? ""]));
    })(),
    "Opomba / alergije": opombaStarsa(p.opomba, p.dodatno),
    "Opomba šole": p.opomba_interna || "",
    Status: STATUS_IME[p.status] || p.status,
    Oddano: p.ustvarjeno ? new Date(p.ustvarjeno).toLocaleString("sl-SI") : "",
  }));
}

function naloziXLSX(): Promise<any> {
  return new Promise((resolve, reject) => {
    if ((window as any).XLSX) return resolve((window as any).XLSX);
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
    s.onload = () => resolve((window as any).XLSX);
    s.onerror = () => reject(new Error("Nalaganje Excel knjižnice ni uspelo."));
    document.head.appendChild(s);
  });
}

const varnoImeDatoteke = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "prijave";

export async function izvoziExcel(vrstice: Record<string, any>[], ime: string) {
  const XLSX = await naloziXLSX();
  const ws = XLSX.utils.json_to_sheet(vrstice);
  ws["!cols"] = Object.keys(vrstice[0] || {}).map((k) => ({
    wch: Math.min(40, Math.max(k.length + 2, ...vrstice.slice(0, 200).map((v) => String(v[k] ?? "").length + 1))),
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Prijave");
  XLSX.writeFile(wb, `${varnoImeDatoteke(ime)}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

// Vsi podatki, ki jih je starš izpolnil na prijavnici (razen imen in kontaktov)
export function podatkiPrijavnice(p: PrijavaZaIzvoz): [string, string][] {
  const d = p.dodatno && typeof p.dodatno === "object" ? p.dodatno : {};
  const vrstice: [string, string][] = [];
  if (p.otrok_znanje) vrstice.push(["Predznanje", p.otrok_znanje]);
  for (const [k, v] of Object.entries(d)) {
    const t = v === true ? "Da" : v === false ? "Ne" : String(v ?? "").trim();
    if (t) vrstice.push([k, t]);
  }
  const naslov = [p.naslov, p.posta].filter(Boolean).join(", ");
  if (naslov) vrstice.push(["Naslov", naslov]);
  return vrstice;
}

export type MoznostiIzpisa = {
  podnaslov?: string;
  program?: boolean; // stolpec Program (ko je na seznamu več programov)
  dodatniStolpec?: { ime: string; vrednost: (p: PrijavaZaIzvoz) => string };
};

// Izpis seznama za tiskanje / PDF — z VSEMI podatki s prijavnice in obema opombama.
// Vrne false, če je brskalnik blokiral novo okno.
export function izvoziPdf(prijave: PrijavaZaIzvoz[], naslov: string, moznosti: MoznostiIzpisa = {}): boolean {
  const esc = (v: any) =>
    String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
  const vecVrstic = (v: string) => esc(v).replace(/\n/g, "<br>");
  const imaSole = prijave.some((p) => (p.opomba_interna || "").trim());
  const glava = [
    "#", "Otrok", "Rojstvo",
    ...(moznosti.program ? ["Program"] : []),
    "Skupina / termin", "Starš", "Telefon", "E-pošta",
    "Podatki s prijavnice", "Opomba starša",
    ...(imaSole ? ["Opomba šole"] : []),
    ...(moznosti.dodatniStolpec ? [moznosti.dodatniStolpec.ime] : []),
    "Status",
  ];
  const vrstice = prijave.map((p, i) => {
    const podatki = podatkiPrijavnice(p).map(([k, v]) => `<div><b>${esc(k)}:</b> ${vecVrstic(v)}</div>`).join("");
    const celice = [
      `<td class="st">${i + 1}</td>`,
      `<td><b>${esc(p.otrok_ime)} ${esc(p.otrok_priimek)}</b></td>`,
      `<td class="nw">${esc(datum(p.otrok_rojstvo))}</td>`,
      ...(moznosti.program ? [`<td>${esc(p.program_naziv || p.program)}</td>`] : []),
      `<td>${esc(skupinaPrijave(p))}</td>`,
      `<td>${esc(p.starsi_ime)} ${esc(p.starsi_priimek)}</td>`,
      `<td class="nw">${esc(p.telefon)}</td>`,
      `<td class="em">${esc(p.email)}</td>`,
      `<td class="pod">${podatki}</td>`,
      `<td class="op">${vecVrstic(opombaStarsa(p.opomba, p.dodatno))}</td>`,
      ...(imaSole ? [`<td class="op sola">${vecVrstic(p.opomba_interna || "")}</td>`] : []),
      ...(moznosti.dodatniStolpec ? [`<td>${esc(moznosti.dodatniStolpec.vrednost(p))}</td>`] : []),
      `<td class="nw">${esc(STATUS_IME[p.status] || p.status)}</td>`,
    ];
    return `<tr>${celice.join("")}</tr>`;
  });
  const pod = moznosti.podnaslov || "";
  const html = `<!doctype html><html lang="sl"><head><meta charset="utf-8"><title>${esc(naslov)}</title>
<style>@page{size:A4 landscape;margin:8mm}body{font-family:Arial,Helvetica,sans-serif;font-size:9px;color:#1B2733;margin:0}
h1{font-size:14px;color:#0C2340;margin:0 0 2px}p{margin:0 0 8px;color:#5B6B7B}table{width:100%;border-collapse:collapse}
th{background:#0C2340;color:#fff;text-align:left;padding:4px;font-size:8.5px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
td{padding:3px 4px;border-bottom:1px solid #DDE3EA;vertical-align:top}tr{page-break-inside:avoid}
tr:nth-child(even) td{background:#F6F8FB;-webkit-print-color-adjust:exact;print-color-adjust:exact}
td.st{color:#5B6B7B;width:16px}td.nw{white-space:nowrap}td.em{word-break:break-all;max-width:120px}
td.pod{min-width:120px}td.pod div{margin-bottom:1px}td.op{min-width:90px;max-width:180px}
td.sola{background:#FFFBEB!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>
<h1>${esc(naslov)}</h1><p>${esc(pod)}${pod ? " · " : ""}${prijave.length} otrok · izpisano ${new Date().toLocaleString("sl-SI")}</p>
<table><thead><tr>${glava.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>
${vrstice.join("\n")}
</tbody></table><script>window.onload=function(){setTimeout(function(){window.print()},200)}</script></body></html>`;
  const w = window.open("", "_blank");
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  return true;
}
