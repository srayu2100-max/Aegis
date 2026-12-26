// Takes the place of Talio's src/pdf/doctabs.ts: one document per window, so the "bar" is one tab.
// @ts-ignore
import { S, bump } from "@talio/lib/live";
const A = (window as any).aegis;
export const persist = () => {};
export const dropTab = () => { A.close(); };
export const tabOf = (id) => (S.tabs || []).find(t => t.id === id) || null;
// Another document of this app opens in a new window. One for another app (Create PDF and Open in PdfCraft) is kept in
// My Documents and opened with the computer's own program for that kind of file.
export function openTab(app, payload: any = {}) { (async () => { const o = payload.open, f = o && (o.file ? { name: o.file.name, bytes: new Uint8Array(await o.file.arrayBuffer()) } : o.buf ? { name: o.name, bytes: new Uint8Array(o.buf) } : null);
  if (app === S.offlineApp) return A.newWindow(f); if (!f) return; try { const r = await A.openOther(f); if (r.err) alert(`${r.name} is in Documents › Aegis. No program on this computer opens it yet.`); } catch (e) { alert(e.message); } bump(); })(); }
export const switchTab = () => {}, closeTab = () => { A.close(); };
