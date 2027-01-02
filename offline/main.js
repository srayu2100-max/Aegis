// The Aegis apps: Quill, Sumbook, Stage, PDF, Blueprint and Netprint (WordCraft, GridCraft, DeckCraft, PdfCraft, DiagramCraft
// and NetCraft before 1.1.0), each built as its own app
// (offline/build.mjs writes app.json, which says which one this is). No sign-in and no internet: every request that
// isn't for a file inside the app is refused.
//
// Files are ordinary files. "My Documents" in the screens is the folder Documents/Aegis; a file opened from anywhere
// else is saved back where it came from. The page never sees or chooses a path: it names a file and a folder label,
// and this process turns those into a path.
const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, session, shell } = require("electron");
const path = require("path"), fs = require("fs"), fsp = fs.promises, { spawn, execFile } = require("child_process");

const ME = JSON.parse(fs.readFileSync(path.join(__dirname, "app.json"), "utf8"));
const HOST = "offline.aegis.invalid", ROOT = path.join(__dirname, "www");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".txt": "text/plain; charset=utf-8" };
app.setName(ME.name);
// The app itself never connects: its own pages can't look up any name (and are refused in serve). Only Talio's two addresses
// exist, for the Talio window, which opens when the person sends something to Paperless or by email.
const TALIO_TEST = !app.isPackaged && process.env.AEGIS_TEST_TALIO, TALIO = TALIO_TEST || "https://talioenterprisesuite.cloud/", TALIO_HOSTS = [new URL(TALIO).hostname, "fanxtlynaooxywfgtird.supabase.co"];
app.commandLine.appendSwitch("host-resolver-rules", ["MAP * ~NOTFOUND", ...TALIO_HOSTS.map(h => `EXCLUDE ${h}`)].join(" , ")); app.commandLine.appendSwitch("no-proxy-server");
// The settings folder keeps the name from before 1.1.0, so an update keeps the person's settings and drafts.
app.setPath("userData", path.join(app.getPath("appData"), `Aegis ${ME.was}`));
if (process.env.AEGIS_TEST_DOCS) app.setPath("documents", process.env.AEGIS_TEST_DOCS);
const MAC = process.platform === "darwin", COMPUTER = MAC ? "Mac" : "PC";
const home = () => path.join(app.getPath("documents"), "Aegis"); // where versions before 1.3.2 kept files by themselves; now nothing goes there unless the person picks it
// The folder the person chose last, for the Save windows to start in: Documents the first time. One for all the apps.
const LASTDIR = () => path.join(LINK, "last-folder.json"), lastDir = () => { try { const d = JSON.parse(fs.readFileSync(LASTDIR(), "utf8")).dir; if (d && fs.statSync(d).isDirectory()) return d; } catch (e) {} return app.getPath("documents"); };
const useDir = (d) => { try { fs.mkdirSync(LINK, { recursive: true }); fs.writeFileSync(LASTDIR(), JSON.stringify({ dir: d })); } catch (e) {} return d; };
const extOf = (n) => path.extname(String(n)).slice(1).toLowerCase();

// ---- the app's own files ----
async function serve(req) {
  const u = new URL(req.url); if (u.hostname !== HOST) return new Response("This app works offline.", { status: 503 });
  const file = path.normalize(path.join(ROOT, decodeURIComponent(u.pathname)));
  if (!file.startsWith(ROOT + path.sep)) return new Response("Not found", { status: 404 });
  try { const data = await fsp.readFile(file); return new Response(data, { headers: { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "Content-Length": String(data.length), "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache" } }); }
  catch (e) { return new Response("Not found", { status: 404 }); }
}

// ---- files ----
const clean = (n) => String(n || "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").replace(/^\.+|[. ]+$/g, "").trim().slice(0, 140);
// Folder labels for files opened from outside Documents/Aegis: label -> real folder. Only this process adds them.
const outside = new Map(), redirect = new Map(), inOld = (file) => path.resolve(file).startsWith(path.resolve(home()) + path.sep);
function labelOf(dir) {
  if (path.resolve(dir) === path.resolve(home())) return "";
  if (path.resolve(path.dirname(dir)) === path.resolve(home())) return path.basename(dir);
  for (const [l, d] of outside) if (d === dir) return l;
  const base = (clean(path.basename(dir)) || "Computer").slice(0, 36); let l = `${base} (this computer)`;
  for (let i = 2; outside.has(l); i++) l = `${base} (this computer ${i})`;
  outside.set(l, dir); return l;
}
const dirOf = (label) => { const l = String(label || ""); if (!l) return home(); if (outside.has(l)) return outside.get(l); const c = clean(l); return c ? path.join(home(), c) : home(); };
async function put(file, bytes) { // written beside the file first, so a failure never leaves half a file
  await fsp.mkdir(path.dirname(file), { recursive: true }); const tmp = path.join(path.dirname(file), `.~${process.pid}-${Date.now()}.tmp`);
  try { await fsp.writeFile(tmp, bytes); await fsp.rename(tmp, file); } catch (e) { await fsp.rm(tmp, { force: true }).catch(() => {}); throw e; }
}
// The files opened and saved lately, wherever they are, and those in the older Aegis folder: Open in Blueprint and Netprint lists them.
const RECENT = () => path.join(app.getPath("userData"), "recent.json"), recent = () => { try { const l = JSON.parse(fs.readFileSync(RECENT(), "utf8")); return Array.isArray(l) ? l.filter(x => typeof x === "string") : []; } catch (e) { return []; } };
const used = (file) => { const f = path.resolve(file); try { fs.writeFileSync(RECENT(), JSON.stringify([f, ...recent().filter(x => x !== f)].slice(0, 60))); } catch (e) {} app.addRecentDocument(f); };
async function list() {
  const out = [], add = async (dir, folder) => { for (const e of await fsp.readdir(dir, { withFileTypes: true }).catch(() => [])) { if (e.name.startsWith(".") || e.name.startsWith("~$")) continue;
    if (e.isDirectory() && !folder) await add(path.join(dir, e.name), e.name);
    else if (e.isFile()) { const s = await fsp.stat(path.join(dir, e.name)).catch(() => null); if (s) out.push({ id: `${folder}/${e.name}`, name: e.name, folder, size: s.size, at: s.mtime.toISOString() }); } } };
  await add(home(), ""); const old = path.resolve(home()) + path.sep;
  for (const f of recent()) { if (f.startsWith(old)) continue; const s = await fsp.stat(f).catch(() => null), folder = s && labelOf(path.dirname(f)); if (s && s.isFile()) out.push({ id: `${folder}/${path.basename(f)}`, name: path.basename(f), folder, size: s.size, at: s.mtime.toISOString() }); } return out;
}
const free = async (dir, name) => { const e = path.extname(name), b = name.slice(0, name.length - e.length); let n = name; for (let i = 2; fs.existsSync(path.join(dir, n)); i++) n = `${b} (${i})${e}`; return n; };

// ---- the other Aegis apps ----
// Each app is a program of its own. They find each other where the installers put them, hand a file over by opening it, and
// leave a note saying what to do with it ("sign", "protect", "compress") in a folder they share.
const LINK = path.join(app.getPath("appData"), "Aegis Link"), RUNS = ["sign", "protect", "compress"], TEST_APPS = !app.isPackaged && process.env.AEGIS_TEST_APPS;
const sister = (k) => ME.apps.find(a => a.k === k) || null;
function whereIs(a) {
  if (TEST_APPS) { const d = path.join(TEST_APPS, a.k); return fs.existsSync(d) ? d : null; }
  const own = app.getPath("exe"), places = MAC ? [path.join(own, "../../../.."), "/Applications", path.join(app.getPath("home"), "Applications")].map(d => path.join(d, `${a.name}.app`))
    : [path.join(own, "../..", a.name, `${a.name}.exe`), path.join(process.env.LOCALAPPDATA || "", "Programs", "Aegis", a.name, `${a.name}.exe`)];
  return places.find(p => fs.existsSync(p)) || null;
}
const start = (cmd, args) => new Promise((ok) => { const p = spawn(cmd, args, { detached: true, stdio: "ignore" }); p.once("error", () => ok(false)); p.once("spawn", () => { p.unref(); ok(true); }); });
async function openIn(k, file = null, run = "") {
  const a = sister(k); if (!a) return false; let note = null;
  if (file && RUNS.includes(run)) { await fsp.mkdir(LINK, { recursive: true }); note = path.join(LINK, `${k}-${Date.now()}.json`); await fsp.writeFile(note, JSON.stringify({ file: path.resolve(file), run, at: Date.now() })); }
  const at = whereIs(a); let ok = false;
  if (TEST_APPS && k === "mail") ok = !!at && await start(at, file ? [file] : []);
  else if (TEST_APPS) ok = !!at && await start(process.execPath, [...process.argv.slice(1).filter(x => x.startsWith("--")), at, ...(file ? [file] : [])]);
  else if (MAC) ok = await new Promise(done => execFile("/usr/bin/open", [...(at ? ["-a", at] : ["-b", a.id]), ...(file ? [file] : [])], (e) => done(!e))); // -b finds an app kept somewhere else
  else if (at) ok = await start(at, file ? [file] : []);
  if (!ok && note) await fsp.rm(note, { force: true }); return ok;
}
// The note left for this file, if there is one. Each is used once and only for a few minutes.
async function takeRun(file) {
  let run = ""; for (const n of await fsp.readdir(LINK).catch(() => [])) { if (!n.startsWith(`${ME.k}-`) || !n.endsWith(".json")) continue; const p = path.join(LINK, n);
    try { const x = JSON.parse(await fsp.readFile(p, "utf8")), old = Date.now() - x.at > 180000, mine = x.file === path.resolve(file); if (mine && !old && RUNS.includes(x.run)) run = x.run; if (mine || old) await fsp.rm(p, { force: true }); } catch (e) {} }
  return run;
}
const GET = "https://github.com/srayu2100-max/DeskSpace/releases";
async function offerApp(a, win) { const r = await dialog.showMessageBox(win, { type: "info", message: `${a.name} isn't installed on this ${COMPUTER}`, detail: `Install it once and the Aegis apps open each other's files.`, buttons: [`Get ${a.name}`, "Not Now"], defaultId: 0, cancelId: 1, noLink: true }); if (r.response === 0) shell.openExternal(GET); }

// ---- AutoSave (on unless the person turns it off; one setting for all the apps) and earlier versions ----
const SETTINGS = path.join(LINK, "settings.json");
const autosave = () => { try { return JSON.parse(fs.readFileSync(SETTINGS, "utf8")).autosave !== false; } catch (e) { return true; } };
function setAutosave(on) { fs.mkdirSync(LINK, { recursive: true }); fs.writeFileSync(SETTINGS, JSON.stringify({ autosave: !!on })); for (const w of wins.values()) w.win.webContents.send("aegis:autosave", !!on); }
// Before this app first writes over a file, the file as it was is copied here, so AutoSave never costs anybody the original.
const EARLIER = () => path.join(app.getPath("userData"), "Earlier versions"), copied = new Set(), KEEP = 60;
async function keepEarlier(file) {
  if (copied.has(file) || !fs.existsSync(file)) return; const dir = EARLIER(); await fsp.mkdir(dir, { recursive: true });
  const e = path.extname(file), d = new Date(), two = (n) => String(n).padStart(2, "0"), at = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}.${two(d.getSeconds())}`;
  const to = path.join(dir, await free(dir, `${path.basename(file, e)} (${at})${e}`)); await fsp.copyFile(file, to); const now = new Date(); await fsp.utimes(to, now, now).catch(() => {}); copied.add(file);
  const all = []; for (const n of await fsp.readdir(dir)) { const s = await fsp.stat(path.join(dir, n)).catch(() => null); if (s) all.push([s.mtimeMs, n]); }
  for (const [, n] of all.sort((a, b) => b[0] - a[0]).slice(KEEP)) await fsp.rm(path.join(dir, n), { force: true });
}

// The Tools menu: Quill, Sumbook, Stage, Blueprint and Netprint Tools (src/Quill.tsx, src/Sumbook.tsx, src/Stage.tsx, src/Blueprint.tsx, src/Netprint.tsx).
const TOOLS = { word: [["Build from Questions…", "build"], ["Check Details", "check"], ["Two Languages…", "two"], ["Paragraph History", "past"]], grid: [["Why Is This Number?", "why"], ["Rules to Keep", "rules"], ["Try in a Draft…", "draft"], ["Receipts to Rows…", "receipts"]], deck: [["Who Sees What", "who"], ["Languages", "langs"], ["Talk Time", "talk"], ["Small Text", "small"]], diagram: [["Run the Process", "run"], ["Compare Versions…", "versions"], ["Floor Plan in 3D", "floor"]], net: [["What If It Fails?", "fails"], ["Change Plan…", "plan"], ["Compare with the Real Network…", "real"]] };

// ---- Paragraph History (Quill) ----
// Each kept save of a document as its paragraphs' text, one file for each document, only on this computer. A text that is in many
// saves is kept once. The oldest saves go first when there are more than SNAPS, or when the file is larger than HIST_MAX.
const HIST = () => path.join(app.getPath("userData"), "Paragraph history"), SNAPS = 400, HIST_MAX = 12e6, histAt = (file) => path.join(HIST(), `${require("crypto").createHash("sha256").update(path.resolve(file)).digest("hex").slice(0, 40)}.json`);
const histRead = async (file) => { try { const h = JSON.parse(await fsp.readFile(histAt(file), "utf8")); if (Array.isArray(h.texts) && Array.isArray(h.saves)) return h; } catch (e) {} return { file: path.resolve(file), texts: [], saves: [] }; };
let histBusy = Promise.resolve();
const histAdd = (file, paras) => (histBusy = histBusy.catch(() => {}).then(async () => { const h = await histRead(file), at = new Map(h.texts.map((t, i) => [t, i])), now = paras.map(t => { if (!at.has(t)) { at.set(t, h.texts.length); h.texts.push(t); } return at.get(t); }), last = h.saves[h.saves.length - 1];
  if (last && last.p.length === now.length && last.p.every((x, i) => x === now[i])) return; h.saves.push({ at: Date.now(), p: now });
  const pack = () => { const used = new Map(), texts = []; for (const s of h.saves) s.p = s.p.map(i => { if (!used.has(i)) { used.set(i, texts.length); texts.push(h.texts[i]); } return used.get(i); }); h.texts = texts; return JSON.stringify(h); };
  if (h.saves.length > SNAPS) h.saves = h.saves.slice(-SNAPS); let j = pack(); while (j.length > HIST_MAX && h.saves.length > 1) { h.saves = h.saves.slice(Math.ceil(h.saves.length / 4)); j = pack(); } await put(histAt(file), j); }));

const wins = new Map(); // webContents id -> { win, pending, dirty, name, closing }
const of = (e) => { const w = wins.get(e.sender.id); if (!w || !e.senderFrame || e.senderFrame !== e.sender.mainFrame || new URL(e.senderFrame.url).hostname !== HOST) throw new Error("Refused."); return w; };
const readFor = async (file) => ({ name: path.basename(file), folder: labelOf(path.dirname(file)), bytes: await fsp.readFile(file), run: await takeRun(file) });
// The computer's own Save window. Answers the file, always with the ending it should have, or null.
const TEST_SAVE = !app.isPackaged && process.env.AEGIS_TEST_SAVE; // tests: a file that holds the folder to "choose", or nothing for Cancel
async function askWhere(w, name, dir, message = "") {
  const n = clean(name) || "file", x = extOf(n), at = path.join(dir || lastDir(), n); let file = "";
  if (TEST_SAVE) { const d = fs.readFileSync(TEST_SAVE, "utf8").trim(); fs.appendFileSync(`${TEST_SAVE}.log`, `${at}\n`); if (d) file = path.join(d, n); }
  else { const r = await dialog.showSaveDialog(w.win, { defaultPath: at, ...(message ? { message, title: message } : {}), ...(x ? { filters: [{ name: x.toUpperCase(), extensions: [x] }] } : {}) }); file = r.canceled ? "" : r.filePath || ""; }
  if (!file) return null;
  if (x && extOf(file) !== x) { file = `${file}.${x}`; if (fs.existsSync(file)) { const q = await dialog.showMessageBox(w.win, { type: "warning", message: `Replace ${path.basename(file)}?`, buttons: ["Replace", "Cancel"], defaultId: 1, cancelId: 1, noLink: true }); if (q.response !== 0) return null; } }
  useDir(path.dirname(file)); return file;
}
// What the messages say: "Downloads on this Mac".
const placeName = (file) => `${path.basename(path.dirname(file)) || path.dirname(file)} on this ${COMPUTER}`;
const askedDir = (folder) => folder ? dirOf(folder) : ""; // the folder of the document it is made from, when it has one
// Files the person has just named in the computer's own Save window, which has already asked about replacing.
const agreed = new Set();
const bytesOf = (b) => { if (b instanceof Uint8Array) return b; if (b instanceof ArrayBuffer) return new Uint8Array(b); throw new Error("Nothing to save."); };

// Netprint looks at the network this computer is on (netlook.js): only a network of this computer, only after the person has said yes to
// this very look in the computer's own window, and one look at a time. The page can't choose what is looked at beyond that.
let looking = null; const TEST_LOOK = !app.isPackaged && process.env.AEGIS_TEST_LOOK;
ipcMain.handle("aegis:nets", (e) => { of(e); if (ME.k !== "net") return []; return TEST_LOOK ? [JSON.parse(fs.readFileSync(TEST_LOOK, "utf8")).net] : require("./netlook.js").nets(); });
ipcMain.handle("aegis:look", async (e, cidr) => { const w = of(e); if (ME.k !== "net") throw new Error("Refused."); if (looking) throw new Error("Netprint is already looking. Wait until it is done."); if (TEST_LOOK) return JSON.parse(fs.readFileSync(TEST_LOOK, "utf8"));
  const NL = require("./netlook.js"), n = NL.nets().find(x => x.cidr === cidr); if (!n) throw new Error("This computer isn't on that network any more."); const me = looking = { stop: false };
  try { const r = await dialog.showMessageBox(w.win, { type: "question", buttons: ["Look at it", "Cancel"], defaultId: 1, cancelId: 1, message: `Look at the network ${n.cidr}?`, detail: `Netprint sends one ping to each of its ${n.count.toLocaleString("en-US")} addresses (${n.name}), and reads the names and makers of what answers. It changes nothing, and what it finds stays on this computer.\n\nOnly do this on a network you may look at. Some companies see it in their security logs.` }); if (r.response !== 0) return null;
    let last = 0; return await NL.look(n, (a, b) => { if (Date.now() - last > 150 && !w.win.isDestroyed()) { last = Date.now(); w.win.webContents.send("aegis:look", [a, b]); } }, () => me.stop || w.win.isDestroyed()); } finally { looking = null; } });
ipcMain.handle("aegis:look-stop", (e) => { of(e); if (looking) looking.stop = true; });
// A window behind another one is put to sleep by the computer, and its engine then doesn't answer. While Sumbook compares a draft with its
// workbook, or puts its changes in, this app's windows are kept awake: for a minute at most after the last call.
let sleepAgain = 0; const awake = (on) => { clearTimeout(sleepAgain); for (const w of wins.values()) if (!w.win.isDestroyed()) w.win.webContents.setBackgroundThrottling(!on); if (on) sleepAgain = setTimeout(() => awake(false), 60000); };
ipcMain.handle("aegis:awake", (e, on) => { of(e); if (ME.k === "grid") awake(!!on); });
ipcMain.handle("aegis:history-add", async (e, d) => { of(e); if (ME.k !== "word" || !d || !Array.isArray(d.paras) || d.paras.length > 60000) return; const file = placeOf(d); if (fs.existsSync(file)) await histAdd(file, d.paras.map(t => String(t).slice(0, 20000))); });
ipcMain.handle("aegis:history", async (e, d) => { of(e); const h = await histRead(placeOf(d)); return h.saves.map(s => ({ at: s.at, paras: s.p.map(i => String(h.texts[i] ?? "")) })); });
ipcMain.handle("aegis:list", (e) => { of(e); return list(); });
ipcMain.handle("aegis:names", async (e, folder) => { of(e); const d = dirOf(folder); return (await fsp.readdir(d).catch(() => [])).filter(n => !n.startsWith(".") && !agreed.has(path.join(d, n))); });
ipcMain.handle("aegis:read", async (e, d) => { of(e); return fsp.readFile(path.join(dirOf(d.folder), clean(d.name))); });
ipcMain.handle("aegis:trash", async (e, d) => { of(e); await shell.trashItem(path.join(dirOf(d.folder), clean(d.name))); });
// ask: the page can't tell which file this is (another file of the same name was opened inside the app), so ask where.
ipcMain.handle("aegis:save", async (e, { name, folder, mode, bytes, ask }) => { const w = of(e), data = bytesOf(bytes), n = clean(name) || "file", key = `${folder || ""}/${n}`.toLowerCase();
  let file = path.join(dirOf(folder), n), picked = false;
  if (ask) { file = await askWhere(w, n, askedDir(folder)); if (!file) return null; redirect.set(key, file); picked = true; }
  else if (agreed.delete(file)) picked = true; // chosen in the Save window
  else if (mode === "unique") file = path.join(path.dirname(file), await free(path.dirname(file), n));
  else if (redirect.has(key)) file = redirect.get(key);
  // The last word: nothing new goes into Documents/Aegis unless the person has just picked it in the Save window.
  if (!picked && inOld(file) && (mode === "unique" || !fs.existsSync(file))) { file = await askWhere(w, n, ""); if (!file) return null; redirect.set(key, file); }
  const was = fs.existsSync(file); await keepEarlier(file); await put(file, data); used(file);
  return { name: path.basename(file), folder: labelOf(path.dirname(file)), at: placeName(file), replaced: was }; });
// The computer's own Save window, for a file that has no place yet. Answers the name (without its ending) and the folder.
const placeOf = (d) => { const n = clean(d.name), k = `${d.folder || ""}/${n}`.toLowerCase(); return redirect.get(k) || path.join(dirOf(d.folder), n); };
ipcMain.handle("aegis:pick-save", async (e, { name, folder }) => { const w = of(e), n = clean(name) || "file", x = extOf(n), file = await askWhere(w, n, askedDir(folder)); if (!file) return null;
  agreed.add(file); return { name: path.basename(file).slice(0, -(x.length + 1)), folder: labelOf(path.dirname(file)) }; });
// Copies of finished files (Save to PC, Save to Mac): one file asks its name and place, several ask for a folder.
ipcMain.handle("aegis:save-to", async (e, files) => { const w = of(e), l = (files || []).slice(0, 2000).map(f => ({ name: clean(f.name) || "file", data: bytesOf(f.bytes) })); if (!l.length) return null;
  if (l.length === 1) { const file = await askWhere(w, l[0].name); if (!file) return null; await keepEarlier(file); await put(file, l[0].data); return `${path.basename(file)} is saved in ${placeName(file)}.`; }
  const r = await dialog.showOpenDialog(w.win, { title: "Save in", defaultPath: lastDir(), properties: ["openDirectory", "createDirectory"] }); if (r.canceled || !r.filePaths[0]) return null; const d = useDir(r.filePaths[0]);
  for (const f of l) await put(path.join(d, await free(d, f.name)), f.data); return `${l.length} files are saved in ${placeName(path.join(d, "x"))}.`; });
// Where a file picked with an app's own Open button is, so Save puts it back there. preload.js gets the path from Electron
// for a file the person really picked; the page only sees the folder's label.
ipcMain.handle("aegis:place", (e, p) => { of(e); if (typeof p !== "string" || !path.isAbsolute(p) || !fs.existsSync(p)) return null; used(p); return { name: path.basename(p), folder: labelOf(path.dirname(p)) }; });
ipcMain.handle("aegis:set-autosave", (e, on) => { of(e); setAutosave(!!on); tickAutosave(); });
ipcMain.handle("aegis:info", (e) => { of(e); return { autosave: autosave(), computer: COMPUTER }; });
ipcMain.handle("aegis:pending", async (e) => { const w = of(e), p = w.pending; w.pending = null; return p; });
ipcMain.handle("aegis:window", (e, f) => { of(e); open(f ? { name: clean(f.name), folder: typeof f.folder === "string" ? f.folder : "", ...(typeof f.folder === "string" ? {} : { fresh: true }), ...(f.pack ? { pack: true } : {}), bytes: bytesOf(f.bytes) } : null); });
// A file for another app (a PDF made in Quill). It was just saved where the person chose (f.folder), or they choose now; then it opens
// in that Aegis app. When that isn't installed, the computer's own program for that kind of file opens it.
async function saveFor(w, f, message) { const file = await askWhere(w, f.name, askedDir(f.folder), message); if (!file) return null; await keepEarlier(file); await put(file, Buffer.from(bytesOf(f.bytes))); used(file); return file; }
ipcMain.handle("aegis:other", async (e, f) => { const w = of(e); if (!/\.(pdf|docx|xlsx|pptx|vsdx|csv)$/i.test(clean(f.name))) throw new Error("That kind of file can't be opened here.");
  const a = sister(f.app), there = f.saved ? path.join(dirOf(f.folder), clean(f.name)) : "", file = there && fs.existsSync(there) ? there : await saveFor(w, f, a ? `Save ${clean(f.name)}, then it opens in ${a.name}` : ""); if (!file) return { name: "" };
  const name = path.basename(file); if (a && await openIn(a.k, file, f.run)) return { name, app: a.name };
  const err = await shell.openPath(file); return { name, err, at: placeName(file), missing: a ? a.name : "" }; });
// ---- Talio ----
// Paperless and email are Talio's. The Talio window has its own storage and only Talio's page; the person signs in there as
// always, and the page takes the documents sent to it (talio-preload.js; Talio-Enterprise-Suite src/aegis/Link.tsx).
// One sign-in for all the apps: the first app that needs Talio holds the window, and the others leave their documents for it in the
// folder the apps share. Closing the window only hides it, so the sign-in lasts by Talio's own rules (it signs out after 20 minutes
// without use, and after 8 hours), until Paperless › Sign Out, or until the app that holds it closes. Nothing of the sign-in is
// written to the disk or passed between the apps: only the name, to show who is signed in.
let talio = null; // { win, jobs, hello, who }
const HOLD = path.join(LINK, "talio.json"), JOBS = path.join(LINK, "Talio jobs"), alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
const holder = () => { try { const h = JSON.parse(fs.readFileSync(HOLD, "utf8")); return h && h.pid !== process.pid && Date.now() - h.at < 9000 && alive(h.pid) ? h : null; } catch (e) { return null; } }; // another app that has the Talio window now
let holding = null; const holdNow = () => { try { fs.writeFileSync(HOLD, JSON.stringify({ pid: process.pid, k: ME.k, at: Date.now(), who: (talio && talio.who) || "" })); } catch (e) {} };
function hold() { if (holding) return; fs.mkdirSync(JOBS, { recursive: true }); holdNow(); let busy = false; holding = setInterval(async () => { holdNow(); if (busy || !talio) return; busy = true; try { await takeJobs(); } catch (e) {} busy = false; }, 1000); }
function letGo() { if (!holding) return; clearInterval(holding); holding = null; try { if (JSON.parse(fs.readFileSync(HOLD, "utf8")).pid === process.pid) fs.rmSync(HOLD, { force: true }); } catch (e) {} }
const signedInAs = () => { const h = talio ? talio : holder(); return (h && h.who) || ""; };
// Documents another app left here. Each is a note and, beside it, the PDF; both go as soon as they are read. An old one is thrown away.
async function takeJobs() { for (const n of (await fsp.readdir(JOBS).catch(() => [])).filter(n => /^[\w-]+\.json$/.test(n)).sort()) { const p = path.join(JOBS, n), pdf = p.replace(/\.json$/, ".pdf"); let j = null, bytes = null;
    try { j = JSON.parse(await fsp.readFile(p, "utf8")); if (j.pdf) bytes = new Uint8Array(await fsp.readFile(pdf)); } catch (e) { j = null; } await fsp.rm(p, { force: true }); await fsp.rm(pdf, { force: true });
    if (!j || Date.now() - j.at > 60000) continue; if (j.action === "sign-out") { talioOut(); continue; } showTalio(); if (j.action !== "sign-in") pushJob({ ...j.job, ...(bytes ? { bytes } : {}) }, j.from); } }
async function leaveJob(action, job = {}) { const id = `${Date.now()}-${process.pid}-${Math.random().toString(36).slice(2, 8)}`, p = path.join(JOBS, `${id}.json`), { bytes, ...rest } = job; await fsp.mkdir(JOBS, { recursive: true });
  if (bytes) await fsp.writeFile(p.replace(/\.json$/, ".pdf"), bytes); await fsp.writeFile(`${p}.tmp`, JSON.stringify({ at: Date.now(), action, from: ME.name, pdf: !!bytes, job: rest })); await fsp.rename(`${p}.tmp`, p);
  for (let i = 0; i < 40; i++) { await new Promise(z => setTimeout(z, 250)); if (!fs.existsSync(p)) return true; } await fsp.rm(p, { force: true }); await fsp.rm(p.replace(/\.json$/, ".pdf"), { force: true }); return false; }
const showTalio = () => { const w = talio && talio.win; if (!w || w.isDestroyed()) return; if (w.isMinimized()) w.restore(); w.show(); w.focus(); if (MAC) app.focus({ steal: true }); else { w.setAlwaysOnTop(true); w.setAlwaysOnTop(false); } };
const pushJob = (job, from = ME.name) => { talio.jobs.push({ id: `${Date.now()}`, from: String(from || "Aegis").slice(0, 40), ...job }); talio.win.webContents.send("talio:job"); };
function talioOut() { const t = talio; if (!t) return; t.out = true; if (!t.win.isDestroyed()) t.win.destroy(); menu(); }
async function talioSignIn() { if (!talio && holder() && await leaveJob("sign-in")) return; const t = talioWindow(); if (!await t.ready) { if (!t.win.isDestroyed() && talio === t) t.win.destroy(); const w = [...wins.values()][0]; dialog.showMessageBox(...(w ? [w.win] : []), { type: "info", message: "Talio couldn't be reached", detail: "Check the internet connection, then try again.", buttons: ["OK"] }); } }
function talioWindow() {
  if (talio && !talio.win.isDestroyed()) { showTalio(); return talio; }
  const ses = session.fromPartition("persist:talio"), OK = ["clipboard-sanitized-write", "fullscreen"], ours = (u, l = TALIO_HOSTS) => { try { const x = new URL(u); return (/^(https|wss):$/.test(x.protocol) || !!TALIO_TEST) && l.includes(x.hostname); } catch (e) { return false; } };
  ses.setProxy({ mode: "system" }).catch(() => {}); ses.setPermissionRequestHandler((_, p, done) => done(OK.includes(p))); ses.setPermissionCheckHandler((_, p) => OK.includes(p)); if (!MAC) ses.setSpellCheckerEnabled(false);
  ses.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*", "ftp://*/*"] }, (d, done) => done({ cancel: !ours(d.url) }));
  const win = new BrowserWindow({ width: 1320, height: 860, minWidth: 900, minHeight: 600, title: "Talio", icon: path.join(__dirname, "icon.png"), webPreferences: { session: ses, contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, preload: path.join(__dirname, "talio-preload.js") } });
  const t = talio = { win, jobs: [], hello: null, who: "", out: false }; hold(); const page = (u) => ours(u, TALIO_HOSTS.slice(0, 1)), out = (u) => { if (/^(https?|mailto):/i.test(u)) shell.openExternal(u); };
  t.ready = new Promise((ok) => { t.hello = ok; win.on("closed", () => { ok(false); if (talio === t) { talio = null; letGo(); if (!quitting) menu(); } if (quitting && !wins.size) app.quit(); }); });
  // Closed by the person: hidden while somebody is signed in and this app has a document open, so the next one needs no new sign-in.
  win.on("close", (e) => { if (t.out || quitting || !t.who || !wins.size) return; e.preventDefault(); win.hide(); });
  // An older Talio, no internet, or a page that isn't Talio: the documents wait in the folder instead (talioSend).
  win.webContents.on("did-fail-load", (e, code, why, url, main) => { if (main && code !== -3) t.hello(false); }); win.webContents.on("did-finish-load", () => setTimeout(() => t.hello(false), 12000)); setTimeout(() => t.hello(false), 60000);
  win.webContents.setWindowOpenHandler(({ url }) => { if (url === "about:blank" || url.startsWith("blob:")) return { action: "allow", overrideBrowserWindowOptions: { webPreferences: { preload: undefined } } }; out(url); return { action: "deny" }; });
  for (const ev of ["will-navigate", "will-redirect"]) win.webContents.on(ev, (e, url) => { if (!page(url)) { e.preventDefault(); out(url); } });
  win.loadURL(TALIO, { userAgent: `${win.webContents.getUserAgent()} AegisApps/${ME.version}` }); return t;
}
const fromTalio = (e) => { const t = talio; if (!t || t.win.isDestroyed() || e.sender !== t.win.webContents || !e.senderFrame || e.senderFrame !== e.sender.mainFrame || new URL(e.senderFrame.url).hostname !== TALIO_HOSTS[0]) throw new Error("Refused."); return t; };
ipcMain.on("talio:hello", (e) => { try { fromTalio(e).hello(true); } catch (x) {} });
// Who is signed in, from Talio's own page (talio-preload.js): shown in the Paperless menu, never used to decide anything.
ipcMain.on("talio:who", (e, who) => { try { const t = fromTalio(e), w = String(who || "").replace(/[\u0000-\u001f]/g, " ").slice(0, 80); if (w === t.who) return; t.who = w; holdNow(); menu(); if (!w && !t.win.isVisible()) { t.out = true; t.win.destroy(); } } catch (x) {} });
ipcMain.handle("talio:next", (e) => fromTalio(e).jobs.shift() || null);
// Answers true when Talio has the document (it opens once the person has signed in).
async function talioSend(job) { if (!talio && holder() && await leaveJob("job", job)) return true; const t = talioWindow(); if (!await t.ready) { if (!t.win.isDestroyed()) t.win.destroy(); return false; } pushJob(job); return true; }
const ACTIONS = ["sign", "signOthers", "approve", "file"];
// Nothing is left on the computer when Talio takes the document. When it can't, the person chooses where the PDF is saved.
ipcMain.handle("aegis:paperless", async (e, f) => { const w = of(e); if (!f || !f.bytes) { if (await talioSend({ action: "requests" })) return { name: "", talio: true }; await shell.openExternal(TALIO); return { name: "" }; }
  const name = clean(f.name) || "document.pdf"; if (await talioSend({ action: ACTIONS.includes(f.action) ? f.action : "sign", name, bytes: bytesOf(f.bytes) })) return { name, talio: true };
  const file = await saveFor(w, f, "Talio couldn't take the PDF. Save it, then add it in Talio"); if (!file) return { name: "" };
  shell.showItemInFolder(file); await shell.openExternal(TALIO); return { name: path.basename(file), at: placeName(file) }; });
// Email: Courier, which takes a PDF only from COURIER_BOX (courier/courier.patch, files.rs aegis_box) and starts a message with
// it; the person's own mail program; or Talio's Mail Service, which can attach the PDF by itself.
const COURIER_BOX = path.join(LINK, "Email");
async function toCourier(name, data) {
  await fsp.mkdir(COURIER_BOX, { recursive: true }); const old = Date.now() - 86400000;
  for (const n of await fsp.readdir(COURIER_BOX)) { const p = path.join(COURIER_BOX, n), s = await fsp.stat(p).catch(() => null); if (s && s.isFile() && s.mtimeMs < old) await fsp.rm(p, { force: true }); }
  const to = path.join(COURIER_BOX, await free(COURIER_BOX, name)); await fsp.writeFile(to, data); return openIn("mail", to);
}
ipcMain.handle("aegis:mail", async (e, f) => { const w = of(e), name = clean(f.name) || "document.pdf";
  const here = !!whereIs(sister("mail")), ways = [...(here ? ["Courier"] : []), "Send with Talio", "My Mail Program", "Cancel"];
  const r = await dialog.showMessageBox(w.win, { type: "question", message: `Email ${name}`, detail: `${here ? "Courier and Talio attach" : "Talio attaches"} the PDF for you (Talio: sign in, up to 1 MB). With your own mail program, you save the PDF first and drag it into the message.`, buttons: ways, defaultId: 0, cancelId: ways.length - 1, noLink: true }), way = ways[r.response];
  if (!way || way === "Cancel") return { name: "" }; if (way === "Courier" && await toCourier(name, Buffer.from(bytesOf(f.bytes)))) return { name, courier: true };
  if (way === "Send with Talio" && await talioSend({ action: "email", name, bytes: bytesOf(f.bytes) })) return { name, talio: true };
  const file = await saveFor(w, f, way === "My Mail Program" ? "Save the PDF, then drag it into your message" : `${way} couldn't take the PDF. Save it, then drag it into your message`); if (!file) return { name: "" };
  shell.showItemInFolder(file); await shell.openExternal(`mailto:?subject=${encodeURIComponent(name.replace(/\.[^.]+$/, ""))}`); return { name }; });
// Sumbook › Send Emails: one to each row. Talio shows them and asks before anything goes.
ipcMain.handle("aegis:mails", async (e, list) => { of(e); const l = (Array.isArray(list) ? list : []).slice(0, 500).map(x => ({ to: String(x.to || "").slice(0, 200), subject: String(x.subject || "").slice(0, 250), text: String(x.text || "").slice(0, 20000) })); return l.length ? talioSend({ action: "mails", list: l }) : false; });
ipcMain.on("aegis:state", (e, s) => { let w; try { w = of(e); } catch (x) { return; } w.dirty = !!s.dirty; w.name = String(s.name || "").slice(0, 140); w.used = w.used || w.dirty; const kept = !w.dirty && /^[\d:. APMapm\u202f]{3,12}$/.test(String(s.saved || "")) ? ` (saved ${s.saved})` : "";
  w.win.setTitle(`${w.name ? `${w.name}${w.dirty ? " •" : kept} – ` : ""}${ME.name}`); if (MAC) w.win.setDocumentEdited(w.dirty); });
ipcMain.on("aegis:close", (e) => { const w = of(e); w.closing = true; w.win.close(); });

ipcMain.on("aegis:close-windows", (e, which) => { const me = of(e); for (const w of [...wins.values()]) if (w !== me || which === "all") w.win.close(); });

// ---- windows ----
// Closing with unsaved changes: AutoSave writes them to the file first. Only what it can't save (a new file with no place
// yet) is asked about.
const flushed = new Map();
ipcMain.on("aegis:flushed", (e, ok) => { const f = flushed.get(e.sender.id); if (f) f(!!ok); });
// what: "flush" saves what it can, "check" only looks. Either answers whether nothing is left unsaved, in any open document.
const flush = (w, what = "flush", wait = 20000, late = false) => new Promise((done) => { const id = w.win.webContents.id, end = (ok) => { clearTimeout(t); flushed.delete(id); done(ok); }, t = setTimeout(() => end(late), wait); flushed.set(id, end); w.win.webContents.send(`aegis:${what}`); });
async function closeAsk(w) {
  if ((!w.dirty && await flush(w, "check", 2500, true)) || (autosave() && await flush(w))) { w.closing = true; if (!w.win.isDestroyed()) w.win.close(); return; } if (w.win.isDestroyed()) return;
  const r = await dialog.showMessageBox(w.win, { type: "warning", message: `Save the changes to ${w.name || "this file"}?`, detail: "Your changes will be lost if you don't save them.", buttons: ["Save", "Cancel", "Don't Save"], defaultId: 0, cancelId: 1, noLink: true });
  if (r.response === 2) { w.win.webContents.send("aegis:discard"); setTimeout(() => { w.closing = true; if (!w.win.isDestroyed()) w.win.close(); }, 250); } else if (r.response === 0) w.win.webContents.send("aegis:save-close"); else quitting = false;
}
let quitting = false;
function open(pending = null) {
  const win = new BrowserWindow({ width: 1400, height: 900, minWidth: 800, minHeight: 560, title: ME.name, backgroundColor: "#F4F6FA", icon: path.join(__dirname, "icon.png"),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: process.platform === "darwin", /* elsewhere it would download dictionaries */ preload: path.join(__dirname, "preload.js") } });
  const w = { win, pending, dirty: false, name: "", closing: false, used: !!pending, asking: false }, id = win.webContents.id; wins.set(id, w);
  win.webContents.setWindowOpenHandler(({ url }) => { if (url === "about:blank" || url.startsWith("blob:")) return { action: "allow" }; if (/^(https?|mailto):/i.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { let ok = false; try { ok = new URL(url).hostname === HOST; } catch (x) {} if (!ok) { e.preventDefault(); if (/^(https?|mailto):/i.test(url)) shell.openExternal(url); } });
  // This process asks about unsaved changes, so the page's own "leave?" must not silently keep the window open.
  win.webContents.on("will-prevent-unload", (e) => { if (w.closing) e.preventDefault(); });
  win.on("close", (e) => { if (w.closing) return; e.preventDefault(); if (w.asking) return; w.asking = true; closeAsk(w).finally(() => { w.asking = false; }); });
  win.on("blur", () => { if (w.dirty && !w.asking && autosave() && !win.isDestroyed()) win.webContents.send("aegis:autosave-now"); });
  win.on("closed", () => { wins.delete(id); if (!wins.size && talio && !talio.win.isVisible()) talioOut(); if (quitting && !wins.size) app.quit(); }); // the last document closed: a hidden sign-in doesn't stay behind
  win.loadURL(`https://${HOST}/index.html?app=${ME.k}`); return w;
}
async function openPath(file) {
  try { const f = await readFor(path.resolve(file)); used(file); const blank = [...wins.values()].find(w => !w.used && !w.pending && !w.dirty); open(f); if (blank) blank.win.close(); }
  catch (e) { dialog.showErrorBox(ME.name, `${path.basename(file)} couldn't be opened: ${e.message}`); }
}
const openDialog = async () => { const r = await dialog.showOpenDialog({ title: `Open in ${ME.name}`, defaultPath: lastDir(), filters: [{ name: `${ME.name} files`, extensions: ME.ext }, { name: "All files", extensions: ["*"] }], properties: ["openFile", "multiSelections"] }); if (!r.canceled) for (const f of r.filePaths) await openPath(f); };
const fromArgs = (argv) => argv.slice(1).filter(a => !a.startsWith("-") && ME.ext.includes(extOf(a)) && fs.existsSync(a));

let menuWho = "";
function menu() {
  const who = menuWho = signedInAs(), mac = process.platform === "darwin", focused = () => { const f = BrowserWindow.getFocusedWindow(); return f && wins.get(f.webContents.id); };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: "appMenu" }] : []),
    { label: "File", submenu: [{ label: "New Window", accelerator: "CmdOrCtrl+Shift+N", click: () => open() }, { label: "Open…", accelerator: "CmdOrCtrl+O", click: openDialog }, { label: "Save", accelerator: "CmdOrCtrl+S", click: () => { const w = focused(); if (w) w.win.webContents.send("aegis:save-now"); } },
      { label: "AutoSave", type: "checkbox", checked: autosave(), click: (m) => setAutosave(m.checked) }, { label: "Show Earlier Versions", click: async () => { await fsp.mkdir(EARLIER(), { recursive: true }); shell.openPath(EARLIER()); } },
      { type: "separator" }, { label: "Email as PDF…", click: () => { const w = focused(); if (w) w.win.webContents.send("aegis:talio", "pdf.email"); } }, ...(fs.existsSync(home()) ? [{ label: "Show the Older Aegis Folder", click: () => shell.openPath(home()) }] : []), { type: "separator" }, { role: "close" }, ...(mac ? [] : [{ role: "quit" }])] },
    { role: "editMenu" },
    { label: "Apps", submenu: ME.apps.map(a => a.k === ME.k ? { label: a.name, type: "checkbox", checked: true, enabled: false } : { label: a.name, click: async () => { const w = focused(); if (!await openIn(a.k)) offerApp(a, w ? w.win : undefined); } }) },
    { label: "Paperless", submenu: [["Sign Myself", "pl.signSelf"], ["Get Signatures…", "pl.signOthers"], ["Send to Approve…", "pl.approve"], ["File in Paperless…", "pl.file"], null, ["My Requests", "pl.requests"]].map(x => x ? { label: x[0], click: () => { const w = focused(); if (w) w.win.webContents.send("aegis:talio", x[1]); } } : { type: "separator" }).concat({ type: "separator" }, who ? [{ label: `Connected as ${who}`, enabled: false }, { label: "Open Talio", click: talioSignIn }, { label: "Sign Out of Talio", click: () => talio ? talioOut() : leaveJob("sign-out") }] : [{ label: "Sign In to Talio…", click: talioSignIn }]) },
    ...(TOOLS[ME.k] ? [{ label: "Tools", submenu: TOOLS[ME.k].map(([label, t]) => ({ label, click: () => { const w = focused(); if (w) w.win.webContents.send("aegis:tool", t); } })) }] : []),
    { label: "View", submenu: [{ role: "togglefullscreen" }] }, { label: "Window", role: "window", submenu: [{ role: "minimize" }, { role: "zoom" }, { type: "separator" }, { label: "Side by Side", click: () => tile(true) }, { label: "Arrange All", click: () => tile(false) }, ...(mac ? [{ type: "separator" }, { role: "front" }] : [])] },
    { label: "Help", role: "help", submenu: [{ label: `About ${ME.name}`, click: () => dialog.showMessageBox({ type: "info", message: `${ME.name} ${ME.version}`, detail: `${ME.about}. Part of Aegis, by Talio.${ME.craft ? ` Based on ${ME.was} by the ArtCraft team (open source, MIT or Apache-2.0).` : ""}\n\nWorks without internet. Paperless and Talio's email open in a Talio window, where you sign in once for all the Aegis apps. Your files stay on this computer, in the folders you choose.` }) }] },
  ]));
}

const tickAutosave = () => { const m = Menu.getApplicationMenu(), f = m && m.items.flatMap(i => i.submenu ? i.submenu.items : []).find(i => i.label === "AutoSave"), on = autosave(); if (f && f.checked !== on) { f.checked = on; for (const w of wins.values()) w.win.webContents.send("aegis:autosave", on); } };
app.on("browser-window-focus", () => { tickAutosave(); if (signedInAs() !== menuWho) menu(); });
// Another app may have signed in or out since: looked at now and then, so the menu tells the truth.
setInterval(() => { if (app.isReady() && !quitting && signedInAs() !== menuWho) menu(); }, 3000).unref();

// This app's windows beside each other: the two used last, or all of them.
function tile(two) {
  const all = [...wins.values()].map(w => w.win).filter(w => !w.isDestroyed()), f = BrowserWindow.getFocusedWindow(), l = [...(f && all.includes(f) ? [f] : []), ...all.filter(w => w !== f).reverse()].slice(0, two ? 2 : 9); if (l.length < 2) { const w = f || all[0]; return dialog.showMessageBox(...(w ? [w] : []), { type: "info", message: "Open a second document first", detail: "File › New Window or Open… opens one in its own window.", buttons: ["OK"] }); }
  const a = require("electron").screen.getDisplayMatching(l[0].getBounds()).workArea, cols = l.length <= 3 ? l.length : Math.ceil(Math.sqrt(l.length)), rows = Math.ceil(l.length / cols), cw = Math.floor(a.width / cols), ch = Math.floor(a.height / rows);
  l.forEach((w, i) => { if (w.isMinimized()) w.restore(); if (w.isMaximized()) w.unmaximize(); w.setMinimumSize(Math.min(800, cw), Math.min(560, ch)); w.setBounds({ x: a.x + (i % cols) * cw, y: a.y + Math.floor(i / cols) * ch, width: cw, height: ch }); w.show(); }); }

let early = [];
app.on("open-file", (e, file) => { e.preventDefault(); if (app.isReady()) openPath(file); else early.push(file); });
if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", (_, argv) => { const l = fromArgs(argv); if (l.length) l.forEach(openPath); else open(); });
app.on("before-quit", () => { quitting = true; });
app.on("will-quit", letGo);
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.whenReady().then(async () => {
  protocol.handle("https", serve); protocol.handle("http", () => new Response("", { status: 503 }));
  const ses = session.defaultSession, OK = ["clipboard-read", "clipboard-sanitized-write", "fullscreen", "local-fonts"]; // local-fonts: the apps draw with this computer's own fonts (Calibri, Leelawadee UI, Phetsarath OT…)
  ses.setPermissionRequestHandler((_, p, done) => done(OK.includes(p))); ses.setPermissionCheckHandler((_, p) => OK.includes(p));
  ses.webRequest.onBeforeRequest({ urls: ["ws://*/*", "wss://*/*", "ftp://*/*"] }, (_, done) => done({ cancel: true }));
  if (process.platform !== "darwin") ses.setSpellCheckerEnabled(false);
  menu(); app.on("activate", () => { if (!wins.size) open(); });
  const l = [...early, ...(app.isPackaged || TEST_APPS ? fromArgs(process.argv) : [])]; early = []; if (l.length) { for (const f of l) await openPath(f); if (!wins.size) open(); } else open();
});
