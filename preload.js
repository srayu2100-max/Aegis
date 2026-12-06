// What the Talio page gets from the desktop app, as window.talioDesktop (Talio-Enterprise-Suite src/lib/desktop.ts):
//   app: "secure-office"  the page shows Secure Office only after signing in
const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("talioDesktop", {
  app: "secure-office",
});
