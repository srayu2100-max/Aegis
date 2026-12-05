// Talio Terminal for Windows and Mac: the serial terminal for console cables, as its own app (owner, 5 Dec 2026:
// "it need to be install for windows and mac, this the add on service").
//
// The window shows Talio Terminal (Talio-Enterprise-Suite netconfig/terminal.html, the same file NetConfig offered as
// a download; this repository keeps a copy in talio/netconfig/ and the installer carries it). It is served at
// https://talio-terminal.invalid/ from inside the app, so the page has a fixed secure address and keeps its settings.
// (".invalid" is a name that never exists on the internet.) Nothing is downloaded and no internet connection is needed.
// The USB console cable (serial port) is allowed, and the computer's ports are offered in a dialog.
const { app, BrowserWindow, protocol, net, session, shell, dialog } = require("electron");
const path = require("path");
const fs = require("fs");

const HOST = "talio-terminal.invalid";
const FILE = app.isPackaged ? path.join(process.resourcesPath, "terminal.html") : path.join(__dirname, "..", "talio", "netconfig", "terminal.html");

if (!app.requestSingleInstanceLock()) app.quit();
let win = null;
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

const isApp = (u) => { try { return new URL(u).hostname === HOST; } catch (e) { return false; } };

function createWindow() {
  win = new BrowserWindow({
    width: 1100, height: 720, minWidth: 640, minHeight: 420, title: "Talio Terminal", backgroundColor: "#0b1020",
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  const wc = win.webContents;
  // Saved logs (blob:) stay in the app; any other address opens in the computer's own browser.
  wc.setWindowOpenHandler(({ url }) => {
    if (url === "about:blank" || url.startsWith("blob:") || isApp(url)) return { action: "allow" };
    if (/^(https?|mailto):/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  wc.on("will-navigate", (e, url) => { if (!isApp(url) && !url.startsWith("blob:")) { e.preventDefault(); if (/^(https?|mailto):/i.test(url)) shell.openExternal(url); } });
  win.loadURL(`https://${HOST}/`);
}

app.whenReady().then(() => {
  protocol.handle("https", async (req) => {
    const u = new URL(req.url);
    if (u.hostname !== HOST) return net.fetch(req, { bypassCustomProtocolHandlers: true });
    if (u.pathname !== "/" && u.pathname !== "/index.html") return new Response("Not found", { status: 404 });
    try {
      const data = await fs.promises.readFile(FILE);
      return new Response(data, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" } });
    } catch (e) { return new Response("Talio Terminal is missing from this app. Install it again.", { status: 500 }); }
  });
  // Copy and paste, full screen and the console cable (serial port). No camera, microphone or location.
  const ses = session.defaultSession, OK = ["clipboard-read", "clipboard-sanitized-write", "fullscreen", "serial"];
  ses.setPermissionRequestHandler((wc, perm, done) => done(OK.includes(perm)));
  ses.setPermissionCheckHandler((wc, perm) => OK.includes(perm));
  ses.setDevicePermissionHandler((d) => d.deviceType === "serial");
  // A browser shows its own list of serial ports; here the computer's ports are offered in a dialog.
  ses.on("select-serial-port", (event, ports, wc, done) => {
    event.preventDefault();
    if (!ports.length) { dialog.showMessageBox(win, { type: "info", message: "No console cable was found.", detail: "Plug in the USB console cable, then try again." }).then(() => done("")); return; }
    const names = ports.map((p) => p.displayName || p.portName || p.portId);
    dialog.showMessageBox(win, { type: "question", message: "Choose the console cable", buttons: [...names, "Cancel"], cancelId: names.length, defaultId: 0 })
      .then(({ response }) => done(response < ports.length ? ports[response].portId : ""));
  });
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
