// What Talio's page gets in the Talio window of an Aegis app (main.js talioWindow), as window.aegisLink: the documents this
// person sent there, one at a time. The page can't reach files, the other windows or anything else.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("aegisLink", {
  hello: () => ipcRenderer.send("talio:hello"), next: () => ipcRenderer.invoke("talio:next"),
  onJob: (f) => { const g = () => f(); ipcRenderer.on("talio:job", g); return () => { ipcRenderer.removeListener("talio:job", g); }; },
});
