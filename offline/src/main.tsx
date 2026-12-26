// The page of an offline app: Talio's own editor screen for one document, filling the window.
import { createRoot } from "react-dom/client";
import { Suspense } from "react";
// @ts-ignore
import "@talio/index.css"; import "@talio/legacy.css"; import "@talio/legacy-fix.css";
// @ts-ignore
import { S, bump, useLive } from "@talio/lib/live"; import { hardenRuntime } from "@talio/lib/harden";
import { db } from "./db"; import { unsure } from "./store";
const A = (window as any).aegis, k = new URLSearchParams(location.search).get("app") || "word";
(window as any).__place = (s) => typeof s === "string" ? s.replace(/Documents › Aegis › (.+?) \(this computer(?: \d+)?\)/g, "$1") : s;
// The screen's own code runs before the page is hardened, as in Talio's single file: a few libraries set themselves up
// in ways a frozen Object.prototype refuses.
// @ts-ignore
const Screen = k === "diagram" ? (await import("@talio/diagram/DiagramCraft")).DiagramCraft : k === "net" ? (await import("@talio/netcraft/NetCraft")).NetCraft : (await import("@talio/pdf/CraftHost")).CraftHost;
hardenRuntime();
const DEF = { word: "Document1.docx", grid: "Book1.xlsx", deck: "Presentation1.pptx", pdf: "PDF", diagram: "Untitled diagram", net: "Network" }, drawing = k === "diagram" || k === "net";

(async () => {
  S.offlineApp = k; S.db = db; S.user = { id: async () => "me" }; S.adminName = ""; S.officeOpen = true;
  const f = await A.pending().catch(() => null), id = Math.random().toString(36).slice(2, 11);
  // Which windows are open: an AutoSave draft of an open window isn't offered to another one.
  const locks: any = navigator.locks; if (locks) { locks.request(`tab~${id}`, () => new Promise(() => {})); const q = await locks.query(); S.others = (q.held || []).map(l => l.name).filter(n => n.startsWith("tab~") && n !== `tab~${id}`).map(n => ({ id: n.slice(4), app: k })); }
  const from = f && { kind: "docs", folder: f.folder || "", ...(f.fresh ? { fresh: true } : {}) }, buf = f && new Uint8Array(f.bytes).slice().buffer;
  const tab: any = { id, app: k, name: f ? f.name : DEF[k], dirty: false, awake: true, used: Date.now(), api: {}, run: null, newAt: null, saved: false, origin: from ? { ...from, name: f.name } : null,
    open: f ? (drawing ? { file: new File([buf], f.name), from, app: k === "net" ? "netcraft" : "diagram" } : { name: f.name, buf, from }) : null };
  S.tabs = [...(S.others || []), tab]; S.tabActive = id;
  let last = ""; setInterval(() => { const s = { name: tab.name === DEF.pdf ? "" : tab.name, dirty: !!tab.dirty }, j = JSON.stringify(s); if (j !== last) { last = j; A.state(s); } }, 250);
  const save = (then) => { if (!tab.api.save) return; tab.api.onSaved = then; tab.api.onCancel = () => { tab.api.onSaved = null; }; tab.api.save(); };
  A.on("save-close", () => save(() => A.close())); A.on("save-now", () => save(() => {})); A.on("discard", () => { try { tab.api.discard && tab.api.discard(); } catch (e) {} });
  window.addEventListener("message", (e) => { if (e.origin === location.origin && e.data && e.data.type === "aegis:picked") for (const n of e.data.names || []) unsure.add(String(n).toLowerCase()); });
  // A message goes by itself: after 5 seconds, longer for a long one; "Making…" and "Reading…" stay until the work is done.
  let said = "", since = 0; setInterval(() => { const n = document.querySelector("#pcNote,#dcNote,#ncNote") as HTMLElement | null, t = n ? n.innerText : ""; if (t !== said) { said = t; since = Date.now(); return; }
    if (n && !/…\s*$/.test(t.trim()) && !n.matches(":hover") && Date.now() - since > 5000 + t.length * 30) { const b = n.querySelector("button[aria-label]") as HTMLElement | null; if (b) b.click(); } }, 400);
  function Page() { useLive(); return <><Suspense fallback={null}><Screen k={k} tab={tab} />{S.maker && <div style={{ position: "fixed", inset: 0, zIndex: 200, background: "#fff" }}><Screen key={S.maker.id} k={S.maker.app} tab={S.maker} />
    <button type="button" id="makerClose" onClick={() => { S.maker = null; bump(); }} style={{ position: "fixed", right: 170, top: 7, zIndex: 210, height: 30, padding: "0 14px", borderRadius: 8, border: "1px solid #CBD5E1", background: "#fff", font: "600 13px system-ui", cursor: "pointer" }}>Back to PdfCraft</button></div>}</Suspense></>; }
  createRoot(document.getElementById("root")!).render(<Page />);
})();
