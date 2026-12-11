"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

// Zabeleži ogled vsake strani (brez piškotkov). Admin se ne beleži.
export default function Sledilnik() {
  const pot = usePathname();
  useEffect(() => {
    if (!pot || pot.startsWith("/admin")) return;
    try {
      const u = new URLSearchParams(location.search).get("utm_source") || "";
      const telo = JSON.stringify({ p: pot, r: document.referrer, u });
      if (navigator.sendBeacon) navigator.sendBeacon("/api/obisk", new Blob([telo], { type: "text/plain" }));
      else fetch("/api/obisk", { method: "POST", body: telo, keepalive: true });
    } catch {}
  }, [pot]);
  return null;
}
