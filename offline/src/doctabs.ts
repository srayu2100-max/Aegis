// Takes the place of Talio's src/pdf/doctabs.ts: one document per window, so the "bar" is one tab.
// @ts-ignore
import { S, bump } from "@talio/lib/live";
const A = (window as any).aegis;
export const persist = () => {};
export const dropTab = () => { A.close(); };
export const tabOf = (id) => (S.tabs || []).find(t => t.id === id) || null;
// Another document of this app opens in a new window. One for another app (Create PDF and Open in PdfCraft) is kept in
// My Documents and opened with the computer's own program for that kind of file.
// PdfCraft › Word, Excel or PowerPoint to PDF: that app's own engine (inside PdfCraft, stage.mjs) opens the file over the
// window, makes the PDF and hands it back, which opens it as any other PDF (S.maker, drawn by main.tsx).
export function openTab(app, payload: any = {}) {
  if (S.offlineApp === "pdf" && app !== "pdf" && payload.run && payload.run.toPdf) { const o = payload.open; S.maker = { id: "maker" + Date.now(), app, name: o.name, dirty: false, awake: true, used: Date.now(), api: {}, open: { ...o, from: { kind: "docs", folder: "", name: o.name, fresh: true } }, run: payload.run, newAt: null, origin: null }; bump(); return; }
  if (app === "pdf" && S.maker) { S.maker = null; bump(); }
  (async () => { const o = payload.open, f = o && (o.file ? { name: o.file.name, bytes: new Uint8Array(await o.file.arrayBuffer()) } : o.buf ? { name: o.name, bytes: new Uint8Array(o.buf) } : null);
  if (app === S.offlineApp) return A.newWindow(f); if (!f) return; try { const r = await A.openOther(f); if (r.err) alert(`${r.name} is in Documents › Aegis. No program on this computer opens it yet.`); } catch (e) { alert(e.message); } bump(); })(); }
export const switchTab = () => {}, closeTab = () => { A.close(); };
// Texta › Close others / Close all: here, the app's other windows, or all of them. Each asks about its unsaved changes.
export const othersOf = () => ["others"], closeMany = (ids) => A.closeWindows(ids[0] === "others" ? "others" : "all");
