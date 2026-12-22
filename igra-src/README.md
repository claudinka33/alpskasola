# Izvorna koda igre ALPI

Berljiva koda igre je v `index.html` v tej mapi. Ta mapa se NE objavi na spletu.

Na stran se objavi zakodirana različica `public/igra-alpi/index.html`.
Po vsaki spremembi kode zaženi:

    npx -y -p javascript-obfuscator@4 node scripts/igra-zakodiraj.mjs
