// The Licence window for Talio's Electron apps (NetConfig, Talio Secure Office): a "Licence…" item in the app's Help menu
// that shows the licence's state and loads a licence file. Uses talio-licence.cjs next to it. Master copy in
// Talio-Enterprise-Suite/apps-licence/.
//
//   const licence = require("./talio-licence-electron.cjs").attach({ product: "secureoffice", getWindow: () => win });
//   licence.status()   // the same as talio-licence.cjs start().status()
const { app, Menu, MenuItem, dialog } = require("electron");
const fs = require("fs");
const lic = require("./talio-licence.cjs");

function attach({ product, getWindow = () => null, version = app.getVersion(), site = "" }) {
  const name = lic.PRODUCTS[product] || product;
  const run = lic.start({ product, version, site });
  const show = async () => {
    const s = run.status(), w = getWindow();
    const last = s.checkin ? (s.checkin.ok ? `Last report to Talio: ${new Date(s.checkin.at).toLocaleString()}.` : "Not reported to Talio yet (no internet).") : "";
    const r = await dialog.showMessageBox(w, { type: s.ok ? "info" : "warning", title: `${name} licence`, message: s.ok ? `${name} is licensed` : `${name} licence`,
      detail: [s.message, s.file ? `File: ${s.file}` : "", `This computer: ${s.install}`, last].filter(Boolean).join("\n\n"), buttons: ["Load licence file…", "Close"], defaultId: 1, cancelId: 1 });
    if (r.response !== 0) return;
    const pick = await dialog.showOpenDialog(w, { title: `Choose the ${name} licence file`, filters: [{ name: "Talio licence", extensions: ["lic", "json", "txt"] }], properties: ["openFile"] });
    if (pick.canceled || !pick.filePaths[0]) return;
    let text = ""; try { const st = fs.statSync(pick.filePaths[0]); if (st.size > 8000) throw new Error("too big"); text = fs.readFileSync(pick.filePaths[0], "utf8"); } catch { text = ""; }
    const saved = await lic.saveLicence(product, text);
    if (saved.saved) { await run.recheck(); await dialog.showMessageBox(w, { type: "info", title: `${name} licence`, message: "Licence loaded", detail: saved.message }); }
    else await dialog.showMessageBox(w, { type: "error", title: `${name} licence`, message: "That file was not loaded", detail: saved.message });
  };
  // Into the Help menu of the app's own menu, keeping every other item (Copy, Paste and the rest).
  const addToMenu = () => {
    const menu = Menu.getApplicationMenu(); if (!menu) return;
    let help = menu.items.find(i => i.role === "help" || /help/i.test(i.label || ""));
    if (!help) { help = new MenuItem({ label: "Help", role: "help", submenu: [] }); menu.append(help); }
    if (help.submenu && !help.submenu.items.some(i => i.id === "talio-licence")) help.submenu.append(new MenuItem({ id: "talio-licence", label: "Licence…", click: show }));
    Menu.setApplicationMenu(menu);
  };
  if (app.isReady()) addToMenu(); else app.whenReady().then(addToMenu);
  return { status: run.status, show, stop: run.stop };
}

module.exports = { attach };
