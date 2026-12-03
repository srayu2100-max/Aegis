// Copies the built Talio web application from a Talio-Enterprise-Suite checkout into ./talio, the copy this app
// carries and shows offline. The same files Talio's Cloudflare site serves (Talio-Enterprise-Suite app/build.mjs):
// bundle.html as index.html, cardfonts.js, and the folders it loads.
//   node scripts/copy-talio.mjs [path to Talio-Enterprise-Suite]     (default: ../Talio-Enterprise-Suite)
import { cpSync, rmSync, mkdirSync, copyFileSync, existsSync, writeFileSync } from "fs";
import { execSync } from "child_process";
import { dirname, join, resolve } from "path";
import { fileURLToPath } from "url";
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, "..", "talio");
const TOP = resolve(process.argv[2] || join(HERE, "..", "..", "Talio-Enterprise-Suite"));
if (!existsSync(join(TOP, "bundle.html"))) { console.error(`No bundle.html in ${TOP}. Give the path to a Talio-Enterprise-Suite checkout.`); process.exit(1); }
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
copyFileSync(join(TOP, "bundle.html"), join(OUT, "index.html"));
copyFileSync(join(TOP, "cardfonts.js"), join(OUT, "cardfonts.js"));
for (const d of ["vendor", "i18n", "deckcraft", "gridcraft", "mailcraft", "netconfig", "ocr", "pdfcraft", "wordcraft"])
  if (existsSync(join(TOP, d))) cpSync(join(TOP, d), join(OUT, d), { recursive: true, filter: (s) => !/node_modules|\/src\/|\/target\//.test(s) });
let commit = ""; try { commit = execSync("git rev-parse HEAD", { cwd: TOP }).toString().trim(); } catch (e) {}
writeFileSync(join(OUT, "FROM.json"), JSON.stringify({ repository: "srayu2100-max/Talio-Enterprise-Suite", commit, copiedAt: new Date().toISOString() }, null, 2) + "\n");
console.log(`talio/ ready from ${TOP}${commit ? " @ " + commit.slice(0, 7) : ""}`);
