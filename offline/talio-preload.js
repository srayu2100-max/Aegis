// What Talio's page gets in the Talio window of an Aegis app (main.js talioWindow), as window.aegisLink: the documents this
// person sent there, one at a time. The page can't reach files, the other windows or anything else.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("aegisLink", {
  hello: () => ipcRenderer.send("talio:hello"), next: () => ipcRenderer.invoke("talio:next"),
  onJob: (f) => { const g = () => f(); ipcRenderer.on("talio:job", g); return () => { ipcRenderer.removeListener("talio:job", g); }; },
});
// Who is signed in, for the Paperless menu: read from Talio's own record of this session (src/lib/session.ts), which ends by itself.
let was = null; const look = () => { let who = ""; try { const s = JSON.parse(sessionStorage.getItem("talio_session_v1") || "null"); if (s) who = String(s.who || s.username || (s.kind === "admin" ? "Administrator" : "")); } catch (e) {} if (who !== was) { was = who; ipcRenderer.send("talio:who", who); } };
setInterval(look, 1500);
