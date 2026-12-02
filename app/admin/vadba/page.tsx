import type { Metadata } from "next";
import Vadba from "./Vadba";

// Na telefonu se doda na domači zaslon kot aplikacija »Prisotnost«
export const metadata: Metadata = {
  title: "Prisotnost — Alpska šola",
  manifest: "/prisotnost.webmanifest",
  appleWebApp: { capable: true, title: "Prisotnost", statusBarStyle: "black-translucent" },
  icons: { apple: "/ikona-prisotnost-180.png" },
};

export default function Stran() {
  return <Vadba />;
}
