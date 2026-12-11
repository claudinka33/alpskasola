import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";
import Sledilnik from "@/components/Sledilnik";

const poppins = Poppins({
  subsets: ["latin", "latin-ext"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-poppins",
  display: "swap",
});

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#0C2340",
};

export const metadata: Metadata = {
  title: "Alpska šola Rogla — Migaj z nami, zmaguj zase",
  description: "Največja šola smučanja v Sloveniji. 15+ let izkušenj, 15.000+ zadovoljnih otrok.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sl" className={poppins.variable}>
      <body>
        {children}
        <Sledilnik />
      </body>
    </html>
  );
}
