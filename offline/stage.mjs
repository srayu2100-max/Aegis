// Puts one offline app's files together in a folder that Electron can run:  node offline/stage.mjs <app: word|grid|deck|pdf|diagram|net> <folder>
import fs from "fs"; import path from "path"; import { fileURLToPath } from "url";
const HERE = path.dirname(fileURLToPath(import.meta.url)), TALIO = path.join(HERE, "..", "talio"), LIST = JSON.parse(fs.readFileSync(path.join(HERE, "apps.json"), "utf8"));
export function stage(k, out) {
  const a = LIST.apps.find(x => x.k === k); if (!a) throw new Error(`No app called ${k}.`);
  fs.rmSync(out, { recursive: true, force: true }); const www = path.join(out, "www"); fs.mkdirSync(www, { recursive: true });
  for (const f of ["main.js", "preload.js"]) fs.copyFileSync(path.join(HERE, f), path.join(out, f));
  fs.copyFileSync(path.join(HERE, "icons", `${k}.png`), path.join(out, "icon.png"));
  fs.writeFileSync(path.join(out, "package.json"), JSON.stringify({ name: a.name.toLowerCase(), productName: a.name, version: LIST.version, description: a.about, author: "Talio", main: "main.js", private: true }, null, 2));
  fs.writeFileSync(path.join(out, "app.json"), JSON.stringify({ ...a, version: LIST.version }, null, 2));
  fs.cpSync(path.join(HERE, "editor"), www, { recursive: true });
  fs.cpSync(path.join(TALIO, "vendor"), path.join(www, "vendor"), { recursive: true });
  if (a.craft) { fs.cpSync(path.join(TALIO, a.craft), path.join(www, a.craft), { recursive: true });
    const p = path.join(www, a.craft, "index.html"), html = fs.readFileSync(p, "utf8"); if (!html.includes("<head>")) throw new Error(`${p} has no <head>.`);
    fs.writeFileSync(p, html.replace("<head>", '<head>\n  <script src="../frame.js"></script>')); fs.copyFileSync(path.join(HERE, "frame.js"), path.join(www, "frame.js")); }
  // PdfCraft makes PDFs of Word, Excel and PowerPoint files with those apps' own engines.
  if (k === "pdf") for (const c of ["wordcraft", "gridcraft", "deckcraft"]) fs.cpSync(path.join(TALIO, c), path.join(www, c), { recursive: true });
  return a;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { stage(process.argv[2], path.resolve(process.argv[3])); console.log("staged"); }
