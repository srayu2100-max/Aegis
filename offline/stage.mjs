// Puts one offline app's files together in a folder that Electron can run:  node offline/stage.mjs <app: word|grid|deck|pdf|diagram|net> <folder>
import fs from "fs"; import path from "path"; import { fileURLToPath } from "url";
const HERE = path.dirname(fileURLToPath(import.meta.url)), ENGINES = path.join(HERE, "engines"), LIST = JSON.parse(fs.readFileSync(path.join(HERE, "apps.json"), "utf8"));
const COURIER = JSON.parse(fs.readFileSync(path.join(HERE, "../courier/courier.json"), "utf8")); // the seventh app, made in courier/
export function stage(k, out) {
  const a = LIST.apps.find(x => x.k === k); if (!a) throw new Error(`No app called ${k}.`);
  fs.rmSync(out, { recursive: true, force: true }); const www = path.join(out, "www"); fs.mkdirSync(www, { recursive: true });
  for (const f of ["main.js", "preload.js", "talio-preload.js"]) fs.copyFileSync(path.join(HERE, f), path.join(out, f));
  fs.copyFileSync(path.join(HERE, "icons", `${k}.png`), path.join(out, "icon.png"));
  fs.writeFileSync(path.join(out, "package.json"), JSON.stringify({ name: a.name.toLowerCase(), productName: a.name, version: LIST.version, description: a.about, author: "Talio", main: "main.js", private: true }, null, 2));
  fs.writeFileSync(path.join(out, "app.json"), JSON.stringify({ ...a, version: LIST.version, apps: [...LIST.apps.map(({ k, name, id }) => ({ k, name, id })), { k: "mail", name: COURIER.name, id: COURIER.id }] }, null, 2));
  fs.cpSync(path.join(HERE, "editor"), www, { recursive: true });
  fs.cpSync(path.join(ENGINES, "vendor"), path.join(www, "vendor"), { recursive: true });
  if (a.craft) { fs.cpSync(path.join(ENGINES, a.craft), path.join(www, a.craft), { recursive: true });
    const p = path.join(www, a.craft, "index.html"), html = fs.readFileSync(p, "utf8"); if (!html.includes("<head>")) throw new Error(`${p} has no <head>.`);
    fs.writeFileSync(p, html.replace("<head>", '<head>\n  <script src="../frame.js"></script>')); fs.copyFileSync(path.join(HERE, "frame.js"), path.join(www, "frame.js")); }
  // PDF makes PDFs of Word, Excel and PowerPoint files with those apps' own engines.
  if (k === "pdf") for (const c of ["wordcraft", "gridcraft", "deckcraft"]) fs.cpSync(path.join(ENGINES, c), path.join(www, c), { recursive: true });
  // Reading scans (OCRX) works on the computer too: its readers and language data.
  if (k === "pdf") fs.cpSync(path.join(HERE, "../talio/ocr"), path.join(www, "ocr"), { recursive: true });
  // Netprint looks at the network, and knows the makers of network cards.
  if (k === "net") for (const f of ["netlook.js", "net-makers.txt", "net-makers-LICENSE.txt"]) fs.copyFileSync(path.join(HERE, f), path.join(out, f));
  // Sumbook reads receipts with the same readers, in the languages it offers (src/Sumbook.tsx).
  if (k === "grid") fs.cpSync(path.join(HERE, "../talio/ocr"), path.join(www, "ocr"), { recursive: true, filter: (f) => { const n = path.basename(f), l = /^([a-z]{3})\.traineddata/.exec(n), r = /^rec-([a-z]+)\.tar/.exec(n); return l ? ["eng", "tha", "lao", "khm", "mya", "vie"].includes(l[1]) : r ? ["th", "latin"].includes(r[1]) : true; } });
  return a;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { stage(process.argv[2], path.resolve(process.argv[3])); console.log("staged"); }
