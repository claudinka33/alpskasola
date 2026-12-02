import { NextResponse } from "next/server";
import { pridobiAdminaSPravicami } from "@/lib/auth";
import { imaPravico, lahkoVidiEkipo, jeAdmin } from "@/lib/pravice";

export const dynamic = "force-dynamic";

// Kaj prijavljeni uporabnik vidi (za zavihke na straneh)
export async function GET() {
  const a = await pridobiAdminaSPravicami();
  if (!a) return NextResponse.json({ error: "Ni prijave" }, { status: 401 });
  return NextResponse.json({
    ime: a.ime,
    vloga: a.vloga,
    admin: jeAdmin(a),
    prisotnost: imaPravico(a, "prisotnost"),
    ekipa: lahkoVidiEkipo(a),
  });
}
