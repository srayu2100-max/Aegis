// Builds offline/editor (the editor screens the offline apps show) from Talio's own source.
//   node offline/build-editor.mjs [path to Talio-Enterprise-Suite, with npm ci done]     (default: ../Talio-Enterprise-Suite)
import { createRequire } from "module"; import { execSync } from "child_process"; import fs from "fs"; import path from "path"; import { fileURLToPath, pathToFileURL } from "url";
const HERE = path.dirname(fileURLToPath(import.meta.url)), TOP = path.resolve(process.argv[2] || path.join(HERE, "..", "..", "Talio-Enterprise-Suite")), SRC = path.join(TOP, "src"), OWN = path.join(HERE, "src");
process.chdir(TOP); // Tailwind reads its settings and the source from here
const req = createRequire(path.join(TOP, "package.json")), load = async (n) => import(pathToFileURL(req.resolve(n)).href);
const { build, loadConfigFromFile } = await import(pathToFileURL(path.join(TOP, "node_modules/vite/dist/node/index.js")).href), react = (await load("@vitejs/plugin-react")).default;
// Talio files replaced by the offline ones.
const SWAP = { "pdf/store": "store.ts", "pdf/doctabs": "doctabs.ts", "paperless/handoff": "off.tsx", "paperless/Paperless": "off.tsx", "ocr/Reader": "off.tsx", "suitcase/History": "off.tsx", "suite/Suite": "off.tsx", "suite/systems": "off.tsx", "lib/mail": "off.tsx", "lib/appuse": "off.tsx", "procurement/ProImport": "off.tsx", "tassist": "off.tsx",
  ...Object.fromEntries(["sbhost", "oneid", "pwreset", "storage", "applicant", "welcome", "hoteldata", "offline", "userprefs"].map(f => [`lib/${f}`, "off.tsx"])) };
// Small changes to Talio's screens. A change that no longer fits stops the build, so nothing left out can come back unseen.
const EDIT = [
  ["pdf/CraftHost.tsx", `if (!m.bytes || !m.bytes.byteLength) setNote("Open a PDF first, then choose Read with OCRX.");`, `if (m) setNote("Reading scans (OCRX) isn't part of the offline app. Use it in Aegis, online.");`],
  ["pdf/OfficeTabs.tsx", `, ["paperless", "Paperless"]]`, `]`],
  ["netcraft/NetCraft.tsx", `{[["pdf", "PDF"], ["paperless", "Paperless"]].map(`, `{[["pdf", "PDF"]].map(`],
  ["pdf/CraftHost.tsx", `placeholder="Folder (empty: My Documents)" />`, `placeholder="Folder (empty: Documents › Aegis)" /><button type="button" id="gcPick" className="text-xs font-bold underline" onClick={async () => { const l = await (window as any).aegis.pickFolder(); if (l !== null) setFolder(l); }}>Choose another folder on this computer…</button>`],
  ["diagram/SaveAs.tsx", `This computer (download)`, `Choose a folder…`],
  ["diagram/SaveAs.tsx", `"It's saved on this computer, in your downloads." : "It's kept in My Documents; Download then saves it to this computer."`, `"You choose the folder on this computer." : "It's saved on this computer, in Documents › Aegis."`],
  ["netcraft/NetCraft.tsx", `A drawing from My Documents or this computer.`, `A drawing on this computer.`],
  // Making a PDF of a Word, Excel or PowerPoint file doesn't close PdfCraft here, so unsaved work is no reason to refuse.
  ["pdf/HostTools.tsx", "if (dirty) { setErr(`PdfCraft closes", "if (dirty && !S.offlineApp) { setErr(`PdfCraft closes"],
  // Buttons that need Talio online say so at once, before asking for anything.
  ["pdf/CraftHost.tsx", `const toPaperless = async (action) => {`, `const toPaperless = async (action) => { if (S.offlineApp) return setNote("Paperless (signing and approval) needs Aegis online. It isn't part of the offline app.");`],
  ["pdf/CraftHost.tsx", `if (a === "pl.requests") {`, `if (a === "pl.requests") return toPaperless(""); if (a === "pdf.email" || a.startsWith("texta.mail:")) return setNote("Sending email needs Aegis online. Use Create PDF, then attach the PDF in your own mail program."); if (a === "pl.requests") {`],
  ["pdf/CraftHost.tsx", `S.craftBack = null; return openCraft("pdf"); }`, `S.craftBack = null; setNote("The PDF is saved in Documents › Aegis and opened with this computer's PDF program."); return openCraft("pdf"); }`],
  ["pdf/OfficeTabs.tsx", `if (a === "pdf.settings") return setSet(readSet(app));`, `if (a === "pdf.settings") return setSet(readSet(app)); if (a === "pdf.email" || a.startsWith("pl.")) return setNote("Sending email and Paperless need Aegis online. Use Create PDF, then attach the PDF in your own mail program.");`],
  ["pdf/OfficeTabs.tsx", `leave(); return openPdf(file,`, `setNote("The PDF is saved in Documents › Aegis and opened with this computer's PDF program."); return openPdf(file,`],
  ["pdf/CraftHost.tsx", `if (a.startsWith("texta.mail:")) return textaMail(JSON.parse(a.slice(11)));`, `if (a.startsWith("texta.mail:")) return setNote("Sending email needs Aegis online. It isn't part of the offline app.");`],
  // "saved in My Documents › Desktop (this computer)" is said as "saved in Desktop" (src/main.tsx, __place).
  ...["pdf/CraftHost.tsx", "diagram/DiagramCraft.tsx", "netcraft/NetCraft.tsx"].map(f => [f, `<span>{note}</span>`, `<span>{(globalThis as any).__place(note)}</span>`]),
];
const used = new Set();
const offline = { name: "aegis-offline", enforce: "pre",
  resolveId(id, from) { if (id.startsWith("@talio/")) { const p = path.join(SRC, id.slice(7)); for (const e of ["", ".ts", ".tsx"]) if (fs.existsSync(p + e) && fs.statSync(p + e).isFile()) return p + e; return null; }
    if (from && id.startsWith(".") && from.startsWith(SRC)) { const rel = path.relative(SRC, path.resolve(path.dirname(from), id)).replaceAll("\\", "/").replace(/\.tsx?$/, ""); if (SWAP[rel]) return path.join(OWN, SWAP[rel]); }
    if (from && from.startsWith(OWN) && !id.startsWith(".") && !path.isAbsolute(id)) return this.resolve(id, path.join(SRC, "main.tsx"), { skipSelf: true }); },
  // What Talio calls My Documents is, here, the folder Documents › Aegis on this computer: the screens say so.
  transform(code, id) { let out = code; EDIT.forEach(([f, a, b], i) => { if (id.split("?")[0] === path.join(SRC, f) && out.includes(a)) { out = out.replace(a, () => b); used.add(i); } }); if (/\.tsx?$/.test(id.split("?")[0]) && !id.includes("node_modules")) out = out.replaceAll("My Documents", "Documents › Aegis").replaceAll("AI isn't available in this view. Open Talio inside claude.ai to use it.", "AI needs Aegis online. It isn't part of the offline app."); return out === code ? null : { code: out, map: null }; } };
// Talio's own fix for libraries that clash with its frozen Object.prototype (vite.config.ts, talio-override-fix).
const conf = await loadConfigFromFile({ command: "build", mode: "production" }, path.join(TOP, "vite.config.ts")), fix = (conf.config.plugins || []).flat().find(p => p && p.name === "talio-override-fix");
if (!fix) { console.error("vite.config.ts no longer has talio-override-fix."); process.exit(1); }
const git = (c) => { try { return execSync(c, { cwd: TOP }).toString().trim(); } catch { return ""; } };
await build({ configFile: false, root: OWN, base: "./", plugins: [offline, react(), fix], css: { postcss: TOP }, resolve: { alias: { "@": SRC, "@tassist": path.join(TOP, "supabase/functions/_shared/tassist") } },
  define: { __BUILT_AT__: JSON.stringify(new Date().toISOString()), __COMMIT__: JSON.stringify(git("git rev-parse --short HEAD")), __COMMITS__: '"0"', __SYS_VERSIONS__: "{}", __SHALLOW__: "true", __LIBS__: "{}" },
  build: { target: "es2022", outDir: path.join(HERE, "editor"), emptyOutDir: true, chunkSizeWarningLimit: 1e5 }, logLevel: "warn" });
EDIT.forEach((e, i) => { if (!used.has(i)) { console.error(`${e[0]} has changed: "${e[1].slice(0, 60)}…" isn't there any more. Update EDIT in build-editor.mjs.`); process.exit(1); } });
const page = path.join(HERE, "editor/index.html"); let html = fs.readFileSync(page, "utf8");
html = html.replace("<!--VENDOR-->", `<link rel="stylesheet" href="./vendor/appfonts.css">\n${["xlsx.full.min.js", "jspdf.umd.min.js", "exceljs.min.js"].map(f => `<script src="./vendor/${f}"></script>`).join("\n")}`);
fs.writeFileSync(page, html); fs.writeFileSync(path.join(HERE, "editor/FROM.json"), JSON.stringify({ repository: "srayu2100-max/Talio-Enterprise-Suite", commit: git("git rev-parse HEAD") }, null, 2) + "\n");
console.log("offline/editor ready");
