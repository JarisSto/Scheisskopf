/** Letzter Schritt von bun run build: schreibt dist/sw.js mit der Liste aller Dateien, die offline gebraucht werden. */
const ROOT = `${import.meta.dir}/..`, DIST = `${ROOT}/dist`;
// Nur für Suchmaschinen und Vorschauen
const SKIP = /^(vorschau\.png|robots\.txt|sitemap\.xml|sw\.js)$/;

// Der Hash geht über alle Inhalte. Ändert sich etwas, lädt der Service Worker neu.
const files = [...new Bun.Glob('**/*').scanSync(DIST)].map(f => f.replaceAll('\\', '/')).filter(f => !SKIP.test(f)).sort(), hash = new Bun.CryptoHasher('sha256');
for (const f of files) hash.update(f).update(await Bun.file(`${DIST}/${f}`).arrayBuffer());
const list = files.map(f => `/${f.replace(/(^|\/)index\.html$/, '$1')}`);
await Bun.write(`${DIST}/sw.js`, `const VERSION = '${hash.digest('hex').slice(0, 12)}', FILES = ${JSON.stringify(list)};\n${await Bun.file(`${ROOT}/src/client/sw.js`).text()}`);
