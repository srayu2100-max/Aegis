// The offline apps: Quill, Sumbook, Stage, PDF, Blueprint and Netprint (WordCraft, GridCraft, DeckCraft, PdfCraft, DiagramCraft
// and NetCraft before 1.1.0), each built as its own app
// (offline/build.mjs writes app.json, which says which one this is). No sign-in and no internet: every request that
// isn't for a file inside the app is refused.
//
// Files are ordinary files. "My Documents" in the screens is the folder Documents/Aegis; a file opened from anywhere
// else is saved back where it came from. The page never sees or chooses a path: it names a file and a folder label,
// and this process turns those into a path.
const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, session, shell } = require("electron");
const path = require("path"), fs = require("fs"), fsp = fs.promises;

const ME = JSON.parse(fs.readFileSync(path.join(__dirname, "app.json"), "utf8"));
const HOST = "offline.aegis.invalid", ROOT = path.join(__dirname, "www");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".txt": "text/plain; charset=utf-8" };
app.setName(ME.name);
// Nothing leaves this computer: no name can be looked up and no proxy is used, whatever part of the app asks.
app.commandLine.appendSwitch("host-resolver-rules", "MAP * ~NOTFOUND"); app.commandLine.appendSwitch("no-proxy-server");
// The settings folder keeps the name from before 1.1.0, so an update keeps the person's settings and drafts.
app.setPath("userData", path.join(app.getPath("appData"), `Aegis ${ME.was}`));
if (process.env.AEGIS_TEST_DOCS) app.setPath("documents", process.env.AEGIS_TEST_DOCS);
const home = () => path.join(app.getPath("documents"), "Aegis");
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
const outside = new Map(), redirect = new Map();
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
async function list() {
  const out = [], add = async (dir, folder) => { for (const e of await fsp.readdir(dir, { withFileTypes: true }).catch(() => [])) { if (e.name.startsWith(".") || e.name.startsWith("~$")) continue;
    if (e.isDirectory() && !folder) await add(path.join(dir, e.name), e.name);
    else if (e.isFile()) { const s = await fsp.stat(path.join(dir, e.name)).catch(() => null); if (s) out.push({ id: `${folder}/${e.name}`, name: e.name, folder, size: s.size, at: s.mtime.toISOString() }); } } };
  await add(home(), ""); return out;
}
const free = async (dir, name) => { const e = path.extname(name), b = name.slice(0, name.length - e.length); let n = name; for (let i = 2; fs.existsSync(path.join(dir, n)); i++) n = `${b} (${i})${e}`; return n; };

const wins = new Map(); // webContents id -> { win, pending, dirty, name, closing }
const of = (e) => { const w = wins.get(e.sender.id); if (!w || !e.senderFrame || e.senderFrame !== e.sender.mainFrame || new URL(e.senderFrame.url).hostname !== HOST) throw new Error("Refused."); return w; };
const readFor = async (file) => ({ name: path.basename(file), folder: labelOf(path.dirname(file)), bytes: await fsp.readFile(file) });
const bytesOf = (b) => { if (b instanceof Uint8Array) return b; if (b instanceof ArrayBuffer) return new Uint8Array(b); throw new Error("Nothing to save."); };

ipcMain.handle("aegis:list", (e) => { of(e); return list(); });
ipcMain.handle("aegis:names", async (e, folder) => { of(e); return (await fsp.readdir(dirOf(folder)).catch(() => [])).filter(n => !n.startsWith(".")); });
ipcMain.handle("aegis:read", async (e, d) => { of(e); return fsp.readFile(path.join(dirOf(d.folder), clean(d.name))); });
ipcMain.handle("aegis:trash", async (e, d) => { of(e); await shell.trashItem(path.join(dirOf(d.folder), clean(d.name))); });
// ask: the page can't tell which file this is (another file of the same name was opened inside the app), so ask where.
ipcMain.handle("aegis:save", async (e, { name, folder, mode, bytes, ask }) => { const w = of(e), data = bytesOf(bytes), n = clean(name) || "file", key = `${folder || ""}/${n}`.toLowerCase();
  let file = path.join(dirOf(folder), n);
  if (ask) { const r = await dialog.showSaveDialog(w.win, { defaultPath: file, filters: [{ name: extOf(n).toUpperCase(), extensions: [extOf(n)] }] }); if (r.canceled || !r.filePath) return null; file = r.filePath; redirect.set(key, file); }
  else if (mode === "unique") file = path.join(path.dirname(file), await free(path.dirname(file), n));
  else if (redirect.has(key)) file = redirect.get(key);
  const was = fs.existsSync(file); await put(file, data); app.addRecentDocument(file);
  return { name: path.basename(file), folder: labelOf(path.dirname(file)), replaced: was }; });
ipcMain.handle("aegis:folder", async (e) => { const w = of(e), r = await dialog.showOpenDialog(w.win, { title: "Save in", defaultPath: home(), properties: ["openDirectory", "createDirectory"] }); return r.canceled || !r.filePaths[0] ? null : labelOf(r.filePaths[0]); });
ipcMain.handle("aegis:pending", async (e) => { const w = of(e), p = w.pending; w.pending = null; return p; });
ipcMain.handle("aegis:window", (e, f) => { of(e); open(f ? { name: clean(f.name), folder: "", fresh: true, bytes: bytesOf(f.bytes) } : null); });
// A file for another app (a PDF made in Quill): kept in Documents/Aegis and opened with the computer's own app for it.
ipcMain.handle("aegis:other", async (e, f) => { of(e); const n = clean(f.name); if (!/\.(pdf|docx|xlsx|pptx|vsdx|csv)$/i.test(n)) throw new Error("That kind of file can't be opened here.");
  const file = path.join(home(), await free(home(), n)); await put(file, bytesOf(f.bytes)); const err = await shell.openPath(file); return { name: path.basename(file), err }; });
ipcMain.on("aegis:state", (e, s) => { let w; try { w = of(e); } catch (x) { return; } w.dirty = !!s.dirty; w.name = String(s.name || "").slice(0, 140); w.used = w.used || w.dirty;
  w.win.setTitle(`${w.name ? `${w.name}${w.dirty ? " •" : ""} – ` : ""}${ME.name}`); if (process.platform === "darwin") w.win.setDocumentEdited(w.dirty); });
ipcMain.on("aegis:close", (e) => { const w = of(e); w.closing = true; w.win.close(); });

ipcMain.on("aegis:close-windows", (e, which) => { const me = of(e); for (const w of [...wins.values()]) if (w !== me || which === "all") w.win.close(); });

// ---- windows ----
async function closeAsk(w) {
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
  win.on("close", (e) => { if (w.closing) return; e.preventDefault(); if (!w.dirty) { w.closing = true; return win.close(); } if (w.asking) return; w.asking = true; closeAsk(w).finally(() => { w.asking = false; }); });
  win.on("closed", () => { wins.delete(id); if (quitting && !wins.size) app.quit(); });
  win.loadURL(`https://${HOST}/index.html?app=${ME.k}`); return w;
}
async function openPath(file) {
  try { const f = await readFor(path.resolve(file)); app.addRecentDocument(file); const blank = [...wins.values()].find(w => !w.used && !w.pending && !w.dirty); open(f); if (blank) blank.win.close(); }
  catch (e) { dialog.showErrorBox(ME.name, `${path.basename(file)} couldn't be opened: ${e.message}`); }
}
const openDialog = async () => { const r = await dialog.showOpenDialog({ title: `Open in ${ME.name}`, defaultPath: fs.existsSync(home()) ? home() : app.getPath("documents"), filters: [{ name: `${ME.name} files`, extensions: ME.ext }, { name: "All files", extensions: ["*"] }], properties: ["openFile", "multiSelections"] }); if (!r.canceled) for (const f of r.filePaths) await openPath(f); };
const fromArgs = (argv) => argv.slice(1).filter(a => !a.startsWith("-") && ME.ext.includes(extOf(a)) && fs.existsSync(a));

function menu() {
  const mac = process.platform === "darwin", focused = () => { const f = BrowserWindow.getFocusedWindow(); return f && wins.get(f.webContents.id); };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: "appMenu" }] : []),
    { label: "File", submenu: [{ label: "New Window", accelerator: "CmdOrCtrl+Shift+N", click: () => open() }, { label: "Open…", accelerator: "CmdOrCtrl+O", click: openDialog }, { label: "Save", accelerator: "CmdOrCtrl+S", click: () => { const w = focused(); if (w) w.win.webContents.send("aegis:save-now"); } },
      { type: "separator" }, { label: "Show the Documents › Aegis Folder", click: async () => { await fsp.mkdir(home(), { recursive: true }); shell.openPath(home()); } }, { type: "separator" }, { role: "close" }, ...(mac ? [] : [{ role: "quit" }])] },
    { role: "editMenu" }, { label: "View", submenu: [{ role: "togglefullscreen" }] }, { role: "windowMenu" },
    { label: "Help", role: "help", submenu: [{ label: `About ${ME.name}`, click: () => dialog.showMessageBox({ type: "info", message: `${ME.name} ${ME.version}`, detail: `${ME.about}. Part of Aegis, by Talio.${ME.craft ? ` Based on ${ME.was} by the ArtCraft team (open source, MIT or Apache-2.0).` : ""}\n\nWorks without internet. Your files stay on this computer, in Documents › Aegis or where you opened them from.` }) }] },
  ]));
}

let early = [];
app.on("open-file", (e, file) => { e.preventDefault(); if (app.isReady()) openPath(file); else early.push(file); });
if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", (_, argv) => { const l = fromArgs(argv); if (l.length) l.forEach(openPath); else open(); });
app.on("before-quit", () => { quitting = true; });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.whenReady().then(async () => {
  protocol.handle("https", serve); protocol.handle("http", () => new Response("", { status: 503 }));
  const ses = session.defaultSession, OK = ["clipboard-read", "clipboard-sanitized-write", "fullscreen"];
  ses.setPermissionRequestHandler((_, p, done) => done(OK.includes(p))); ses.setPermissionCheckHandler((_, p) => OK.includes(p));
  ses.webRequest.onBeforeRequest({ urls: ["ws://*/*", "wss://*/*", "ftp://*/*"] }, (_, done) => done({ cancel: true }));
  if (process.platform !== "darwin") ses.setSpellCheckerEnabled(false);
  menu(); app.on("activate", () => { if (!wins.size) open(); });
  const l = [...early, ...(app.isPackaged ? fromArgs(process.argv) : [])]; early = []; if (l.length) { for (const f of l) await openPath(f); if (!wins.size) open(); } else open();
});
