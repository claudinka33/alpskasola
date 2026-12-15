import { NextRequest, NextResponse } from "next/server";
import { pridobiAdminaSPravicami } from "@/lib/auth";
import { jeAdmin } from "@/lib/pravice";
import { vseSkupineZaIzbiro, skupineOsebe, nastaviSkupineOsebe } from "@/lib/uciteljskiDostop";

export const dynamic = "force-dynamic";

// Katere skupine (prisotnost) vidi oseba — ureja samo admin
// GET            → vse skupine za izbiro
// GET ?admin=ID  → + kaj ima ta oseba
// PUT { admin_id, vse_skupine, termin_ids }
export async function GET(req: NextRequest) {
  const a = await pridobiAdminaSPravicami();
  if (!jeAdmin(a)) return NextResponse.json({ error: "Samo admin" }, { status: 403 });
  try {
    const id = parseInt(req.nextUrl.searchParams.get("admin") || "0");
    return NextResponse.json({
      skupine: await vseSkupineZaIzbiro(),
      ...(id ? await skupineOsebe(id) : {}),
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Napaka" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const a = await pridobiAdminaSPravicami();
  if (!jeAdmin(a)) return NextResponse.json({ error: "Samo admin" }, { status: 403 });
  try {
    const d = await req.json();
    await nastaviSkupineOsebe(parseInt(d.admin_id), d.vse_skupine !== false, Array.isArray(d.termin_ids) ? d.termin_ids : []);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Napaka" }, { status: 500 });
  }
}
