// What the page may ask of the app, as window.aegis. Files are named by name and folder label, never by path.
const { contextBridge, ipcRenderer, webUtils } = require("electron");
const call = (c) => (...a) => ipcRenderer.invoke(`aegis:${c}`, ...a);
contextBridge.exposeInMainWorld("aegis", {
  list: call("list"), names: call("names"), read: call("read"), trash: call("trash"), save: call("save"), pending: call("pending"), newWindow: call("window"), openOther: call("other"), pickFolder: call("folder"),
  pickSave: call("pick-save"), saveTo: call("save-to"), info: call("info"), setAutosave: call("set-autosave"), paperless: call("paperless"), mail: call("mail"), mails: call("mails"), history: call("history"), historyAdd: call("history-add"), awake: call("awake"), nets: call("nets"), look: call("look"), lookStop: call("look-stop"),
  place: async (file) => { let p = ""; try { p = webUtils.getPathForFile(file); } catch (e) {} return p ? ipcRenderer.invoke("aegis:place", p) : null; },
  flushed: (ok) => ipcRenderer.send("aegis:flushed", !!ok),
  state: (s) => ipcRenderer.send("aegis:state", s), close: () => ipcRenderer.send("aegis:close"),
  closeWindows: (which) => ipcRenderer.send("aegis:close-windows", which),
  on: (what, f) => { if (["save-close", "save-now", "discard", "flush", "check", "autosave", "autosave-now", "talio", "tool", "look"].includes(what)) ipcRenderer.on(`aegis:${what}`, (_, x) => f(x)); },
});
