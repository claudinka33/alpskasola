// Iz berljive izvorne kode igre (igra-src/index.html) naredi zakodirano
// različico za objavo (public/igra-alpi/index.html).
// Zagon:  npx -y -p javascript-obfuscator@4 node scripts/igra-zakodiraj.mjs
// (ali z nameščenim paketom javascript-obfuscator)
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
let JO;
try { JO = require("javascript-obfuscator"); } catch { JO = require(process.env.JO_PATH || "/tmp/obf/node_modules/javascript-obfuscator"); }

const SRC = "igra-src/index.html", OUT = "public/igra-alpi/index.html";
const html = fs.readFileSync(SRC, "utf8");
const out = html.replace(/<script>([\s\S]*?)<\/script>/g, (_, code) => {
  const r = JO.obfuscate("(function(){" + code + "\n})();", {
    compact: true,
    target: "browser",
    identifierNamesGenerator: "hexadecimal",
    renameGlobals: false,
    stringArray: true,
    stringArrayEncoding: ["base64"],
    stringArrayThreshold: 0.8,
    stringArrayRotate: true,
    stringArrayShuffle: true,
    splitStrings: false,
    controlFlowFlattening: false,
    deadCodeInjection: false,
    selfDefending: true,
    debugProtection: true,
    debugProtectionInterval: 2000,
    disableConsoleOutput: true,
    transformObjectKeys: false,
    unicodeEscapeSequence: false,
    seed: 20261222,
  });
  return "<script>" + r.getObfuscatedCode() + "</script>";
});
fs.writeFileSync(OUT, out.replace(/<!--[\s\S]*?-->/g, ""));
console.log("zakodirano:", OUT, (out.length / 1024).toFixed(0) + " KB");
