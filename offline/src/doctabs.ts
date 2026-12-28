// Takes the place of Talio's src/pdf/doctabs.ts: one document per window, so the "bar" is one tab.
// @ts-ignore
import { S, bump } from "@talio/lib/live"; import { openWith } from "./off";
const A = (window as any).aegis;
export const persist = () => {};
export const dropTab = () => { A.close(); };
export const tabOf = (id) => (S.tabs || []).find(t => t.id === id) || null;
// Another document of this app opens in a new window. One for another app (Create PDF and Open in PDF) is saved
// where the person chooses and opened in that Aegis app.
// PdfCraft › Word, Excel or PowerPoint to PDF: that app's own engine (inside PdfCraft, stage.mjs) opens the file over the
// window, makes the PDF and hands it back, which opens it as any other PDF (S.maker, drawn by main.tsx).
export function openTab(app, payload: any = {}) {
  if (S.offlineApp === "pdf" && app !== "pdf" && payload.run && payload.run.toPdf) { const o = payload.open; S.maker = { id: "maker" + Date.now(), app, name: o.name, dirty: false, awake: true, used: Date.now(), api: {}, open: { ...o, from: { kind: "docs", folder: "", name: o.name, fresh: true } }, run: payload.run, newAt: null, origin: null }; bump(); return; }
  if (app === "pdf" && S.maker) { S.maker = null; bump(); }
  (async () => { const o = payload.open;
    // A Netprint drawing opened or made while another is open (NetCraft openInTab): its data goes to the new window.
    if (o && o.net) return A.newWindow({ name: "drawing.netcraft.json", bytes: new TextEncoder().encode(JSON.stringify({ net: o.net, name: o.name, from: o.from, view: o.view })), pack: true });
    const file = o && (o.file || (o.buf ? new File([o.buf], o.name) : null));
    if (app === S.offlineApp) return A.newWindow(file ? { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()), ...(o.from && !o.from.fresh && o.from.kind === "docs" ? { folder: o.from.folder || "" } : {}) } : null);
    if (file) { const c = String((payload.run && payload.run.cmd) || ""); await openWith(file, app, c === "protect.password" ? "protect" : c === "optimize.reduce" ? "compress" : "", o.from && !o.from.fresh && o.from.kind === "docs" ? o.from : null); bump(); } })(); }
export const switchTab = () => {}, closeTab = () => { A.close(); };
// Texta › Close others / Close all: here, the app's other windows, or all of them. Each asks about its unsaved changes.
export const othersOf = () => ["others"], closeMany = (ids) => A.closeWindows(ids[0] === "others" ? "others" : "all");
