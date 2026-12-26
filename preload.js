// What the Talio page gets from the desktop app, as window.talioDesktop (Talio-Enterprise-Suite src/lib/desktop.ts):
//   app: "secure-office"  the page shows Secure Office only after signing in
//   version               this app's version (main.js passes it), shown on Talio Support tickets sent from here
const { contextBridge } = require("electron");
const arg = (process.argv || []).find(a => a.startsWith("--talio-version="));

contextBridge.exposeInMainWorld("talioDesktop", {
  app: "secure-office",
  version: arg ? arg.slice("--talio-version=".length).slice(0, 30) : "",
});
