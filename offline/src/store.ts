// Takes the place of Talio's src/pdf/store.ts in the offline apps: the same functions, but My Documents is the folder
// the person chooses in the computer's own Save window (main.js) instead of their space in the database. docs is the files used lately.
import { useEffect, useState } from "react";
const A = (window as any).aegis;
export const DOC_MAX = Infinity, VERSIONS = 0, BIN_DAYS = 0;
export const cleanName = (n) => String(n || "").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").trim().slice(0, 140);
export const sameName = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();
const TYPE = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", vsdx: "application/vnd.ms-visio.drawing", csv: "text/csv", txt: "text/plain", png: "image/png", jpg: "image/jpeg", svg: "image/svg+xml" };
export const typeOf = (n) => TYPE[(String(n).match(/\.([^.]+)$/) || [])[1]?.toLowerCase()] || "";
// Where each open file is. The apps' own Open window and dropped files only give a name; Electron says where a really picked
// file is (preload.js place), so Save and AutoSave put it back there. When two files of one name are open the place isn't
// certain: Save asks where, and AutoSave keeps a copy inside the app instead.
export const unsure = new Set<string>(), places = new Map<string, any>();
export function placeAt(name, folder) { const k = String(name).toLowerCase(), was = places.get(k); if (was && was.folder !== folder) unsure.add(k); places.set(k, { kind: "docs", folder, name }); }
export async function picked(files) { for (const f of files || []) { const at = f instanceof File ? await A.place(f).catch(() => null) : null; if (at) placeAt(at.name, at.folder); else unsure.add(String(f.name || f).toLowerCase()); } }
// What CraftHost should save this name to: its place, "?" when that isn't certain, or null when it has none.
(window as any).__placeOf = (name) => { const k = String(name || "").toLowerCase(); return unsure.has(k) ? "?" : places.get(k) || null; };
let docs: any = null; const users = new Set<() => void>();
export const refresh = async () => { docs = (await A.list()).map(d => ({ ...d, type: typeOf(d.name), kind: "pdfdoc" })).sort((a, b) => String(b.at).localeCompare(String(a.at))); users.forEach(f => f()); };
export function useDocs(bin = false) { const [, tick] = useState(0);
  useEffect(() => { const f = () => tick(t => t + 1); users.add(f); refresh(); const on = () => refresh(); window.addEventListener("focus", on); return () => { users.delete(f); window.removeEventListener("focus", on); }; }, []);
  return bin ? [] : docs; }
export async function saveDoc(file, { folder = "", mode = "replace" }: any = {}) {
  if (!file || !file.size) throw new Error("That file is empty.");
  const name = cleanName(file.name) || "file", key = name.toLowerCase(), ask = mode === "replace" && unsure.has(key);
  const r = await A.save({ name, folder: String(folder || ""), mode, ask, bytes: new Uint8Array(await file.arrayBuffer()) });
  if (!r) throw new Error(`${name} wasn't saved.`); if (ask) unsure.delete(key); if (mode === "replace" || ask) places.set(r.name.toLowerCase(), { kind: "docs", folder: r.folder, name: r.name }); else placeAt(r.name, r.folder); refresh();
  if ((window as any).__saved) file.arrayBuffer().then(b => (window as any).__saved(r.name, r.folder, new Uint8Array(b))); // Paragraph History (Quill.tsx)
  return { id: `${r.folder}/${r.name}`, ...r, size: file.size, renamed: r.name !== name };
}
export async function loadDoc(d) { return new File([await A.read({ name: d.name, folder: d.folder || "" })], d.name, { type: typeOf(d.name) }); }
export async function findDoc(folder, name) { await refresh(); return docs.find(d => d.folder === String(folder || "") && sameName(d.name, name)) || null; }
export async function docNames(folder = "") { return A.names(String(folder || "")); }
export async function trashDoc(d) { await A.trash({ name: d.name, folder: d.folder || "" }); refresh(); }
export const deleteDoc = trashDoc;
// A file with no place yet: the computer's own Save window, which also asks about replacing. Null when the person cancels.
export async function saveDocAsk(file, { folder = "" }: any = {}) { const x = (String(file.name).match(/\.[^.]+$/) || [""])[0], p = await A.pickSave({ name: file.name, folder: String(folder || "") }); if (!p) return null;
  return saveDoc(new File([file], p.name + x, { type: file.type }), { folder: p.folder, mode: "unique" }); }
// Exports: one Save window for each export. The other files of the same export (a picture for each page) go to the same folder.
let line: Promise<any> = Promise.resolve(), last: any = { t: 0, p: null };
export function saveExport(file, folder = "") { const at = Date.now(); return line = line.catch(() => null).then(async () => { const more = at < last.t + 1500; if (more && !last.p) return null;
  const r = more ? await saveDoc(file, { folder: last.p.folder, mode: "unique" }) : await saveDocAsk(file, { folder }); last = { t: Date.now(), p: more ? last.p : r }; return r; }); }
const no = async () => { throw new Error("That isn't part of the offline app."); };
export const loadDocVersion = no, restoreDocVersion = no, renameDoc = no, moveDoc = no, restoreDoc = no;
