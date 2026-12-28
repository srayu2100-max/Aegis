// The page of an offline app: Talio's own editor screen for one document, filling the window.
import { createRoot } from "react-dom/client";
import { Suspense } from "react";
// @ts-ignore
import "@talio/index.css"; import "@talio/legacy.css"; import "@talio/legacy-fix.css";
// @ts-ignore
import { S, bump, useLive } from "@talio/lib/live"; import { hardenRuntime } from "@talio/lib/harden";
import { db } from "./db"; import { picked, placeAt } from "./store"; import { fontsFor } from "./fonts"; import { QuillTools, remember } from "./Quill"; import { SumbookTools, rulesNow } from "./Sumbook"; import { StageTools, Clock } from "./Stage"; import { BlueprintTools } from "./Blueprint"; import { NetprintTools } from "./Netprint";
const A = (window as any).aegis, k = new URLSearchParams(location.search).get("app") || "word";
const W = window as any, info = await A.info(); W.__pc = info.computer; // "PC" or "Mac"
// A short message over the page, for what happens outside it (another app opened, Paperless, email).
let toast = "", toastOff: any = 0; W.__say = (t) => { toast = t; clearTimeout(toastOff); toastOff = setTimeout(() => { toast = ""; bump(); }, 7000 + t.length * 45); bump(); };
// Where a file picked in Blueprint or Netprint is, so Save puts it back there.
W.__from = async (f) => { const p = await A.place(f).catch(() => null); return p ? { kind: "docs", folder: p.folder } : null; };
(window as any).__place = (s) => typeof s === "string" ? s.replace(/Documents › Aegis › (.+?) \(this computer(?: \d+)?\)/g, `$1 on this ${info.computer}`) : s;
// The screen's own code runs before the page is hardened, as in Talio's single file: a few libraries set themselves up
// in ways a frozen Object.prototype refuses.
// @ts-ignore
const Screen = k === "diagram" ? (await import("@talio/diagram/DiagramCraft")).DiagramCraft : k === "net" ? (await import("@talio/netcraft/NetCraft")).NetCraft : (await import("@talio/pdf/CraftHost")).CraftHost;
hardenRuntime();
const DEF = { word: "Document1.docx", grid: "Book1.xlsx", deck: "Presentation1.pptx", pdf: "PDF", diagram: "Untitled diagram", net: "Network" }, drawing = k === "diagram" || k === "net";

(async () => {
  // A Netprint drawing handed over by another window (doctabs.ts).
  let pack: any = null;
  S.offlineApp = k; S.db = db; S.user = { id: async () => "me" }; S.adminName = ""; S.officeOpen = true;
  const f = await A.pending().catch(() => null), id = Math.random().toString(36).slice(2, 11);
  // Which windows are open: an AutoSave draft of an open window isn't offered to another one.
  const locks: any = navigator.locks; if (locks) { locks.request(`tab~${id}`, () => new Promise(() => {})); const q = await locks.query(); S.others = (q.held || []).map(l => l.name).filter(n => n.startsWith("tab~") && n !== `tab~${id}`).map(n => ({ id: n.slice(4), app: k })); }
  if (f && f.pack) { try { pack = JSON.parse(new TextDecoder().decode(new Uint8Array(f.bytes))); f.name = pack.name || DEF.net; } catch (e) {} }
  if (f && !f.fresh && !f.pack) placeAt(f.name, f.folder || "");
  const RUN = { sign: ["sign.fill.signature", "Sign"], protect: ["protect.password", "Protect with password"], compress: ["optimize.reduce", "Reduce file size"] }[(f && f.run) || ""];
  const from = f && { kind: "docs", folder: f.folder || "", ...(f.fresh ? { fresh: true } : {}) }, buf = f && new Uint8Array(f.bytes).slice().buffer;
  const tab: any = { id, app: k, name: f ? f.name : DEF[k], dirty: false, awake: true, used: Date.now(), api: {}, run: RUN && k === "pdf" ? { cmd: RUN[0], label: RUN[1] } : null, newAt: null, saved: false, origin: from ? { ...from, name: f.name } : null,
    open: pack ? { net: pack.net, name: pack.name, from: pack.from, view: pack.view } : f ? (drawing ? { file: new File([buf], f.name), from, app: k === "net" ? "netcraft" : "diagram" } : { name: f.name, buf, from }) : null };
  S.tabs = [...(S.others || []), tab]; S.tabActive = id;
  // ---- AutoSave ----
  // A few seconds after a pause in the work, unsaved changes go to the file itself; a document that has no file yet is kept
  // in the app (db.ts) and offered back after a crash. Leaving the window saves at once.
  let on = info.autosave, savedAt = "", busy: Promise<boolean> | null = null, lastInput = 0, lastSave = 0; const GAP = W.__AUTOSAVE_MS || 10000, KEPT = `draw/${k}~`;
  let latest: any = null, stored = "", recovered: any = null;
  W.__keep = (name, d) => { latest = { name, d }; };
  // more: other documents open in this window with unsaved work, or work that is only in the app's own copy.
  let more = false; const look = async () => { if (!tab.api.more) return; const m = await tab.api.more(); more = m.others || m.kept; };
  const isDirty = () => !!(tab.dirty || recovered || more), touched = () => { lastInput = Date.now(); };
  for (const e of ["keydown", "pointerdown", "wheel"]) window.addEventListener(e, touched, true);
  // ---- this computer's fonts, for what the documents use ----
  const win = () => (document.querySelector("#pcFrame") as any)?.contentWindow, fonts = fontsFor(k, win); W.__fontsFirst = (b) => fonts.first(new Uint8Array(b)).catch(() => {});
  // ---- the AutoSave switch at the top of Quill and Sumbook: theirs is always off, so ours is drawn in its place ----
  let sw: any = null; const swLook = async () => { if (k !== "word" && k !== "grid" && k !== "deck") return; const w = win(), a = w && w[k === "word" ? "wordcraft" : k === "grid" ? "gridcraft" : "deckcraft"]; let n: any = null;
    try { const u = a && await a.uiInspect({}), v = u && u.view; if (u) { if (k === "word" && u.canvasRect && !v.fullScreen && !v.fullScreenView && !v.readMode && !u.dialog) n = { dark: !!v.darkMode }; if (k === "grid" && !u.backstage && !u.dialog && u.ui && (u.ui.interfaceScale || 100) === 100) n = { dark: !!u.ui.dark }; if (k === "deck" && !u.backstage && !u.dialog && !u.showing && !u.home) n = { dark: false }; } } catch (e) {}
    if (n) n.y = Math.round(document.querySelector("#pcFrame")!.getBoundingClientRect().top); if (JSON.stringify(n) !== JSON.stringify(sw)) { sw = n; bump(); } };
  const listen = () => { const w = (document.querySelector("#pcFrame") as any)?.contentWindow; if (w && !w.__heard) { try { for (const e of ["keydown", "pointerdown", "wheel"]) w.addEventListener(e, touched, true); w.__heard = true; for (const e of ["pointerup", "keyup"]) w.addEventListener(e, () => { setTimeout(swLook, 60); setTimeout(swLook, 300); }, true);
      for (const e of ["input", "compositionend", "paste"]) w.addEventListener(e, (x: any) => fonts.need(String(x.data || (x.clipboardData && x.clipboardData.getData("text/plain")) || "")), true); setInterval(() => { if (Date.now() - lastInput > 1200) fonts.look(); }, 4000); setInterval(() => { const idle = () => Date.now() - lastInput > 2500 && !busy; if (idle()) fonts.more(idle); }, 700); } catch (x) {} } };
  const keepDrawing = async () => { if (!drawing) return; if (!isDirty()) { if (stored) { stored = ""; await db.doc(KEPT + id).delete(); } return; }
    if (!latest) return; const j = JSON.stringify(latest.d); if (j === stored) return; stored = j; await db.doc(KEPT + id).set({ name: latest.name, at: new Date().toISOString(), json: j }); };
  const mine = () => tab.origin && !tab.origin.fresh && tab.src && String(tab.src).toLowerCase() === String(tab.name).toLowerCase();
  // force: the window is closing. Answers true when nothing is left unsaved.
  const auto = (force = false): Promise<boolean> => busy || (busy = (async () => { try { if (!isDirty()) return true; let ok = false;
      if (!drawing) ok = !!(tab.api.auto && await tab.api.auto(force));
      else { await keepDrawing(); if (mine() && tab.api.save) { document.body.classList.add("autosaving"); try { await Promise.race([new Promise<void>((res) => { tab.api.onSaved = res; tab.api.onCancel = res; tab.api.save(); }), new Promise((res) => setTimeout(res, 20000))]); await new Promise(z => setTimeout(z, 80)); ok = !tab.dirty; } finally { tab.api.onSaved = tab.api.onCancel = null; setTimeout(() => { (document.querySelector("#dcNote button[aria-label],#ncNote button[aria-label]") as HTMLElement | null)?.click(); document.body.classList.remove("autosaving"); }, 400); } } }
      if (!drawing) { await new Promise(z => setTimeout(z, 200)); await look(); }
      if (ok) savedAt = new Date().toLocaleTimeString(undefined, { timeStyle: "short" }); return ok && !isDirty(); } catch (e) { return false; } finally { lastSave = Date.now(); busy = null; } })());
  setInterval(() => { listen(); swLook(); if (on && isDirty() && Date.now() - lastInput > 1500 && Date.now() - lastSave > GAP) auto(); else if (drawing && !busy) keepDrawing().catch(() => {}); }, 1000);
  setInterval(() => { if (!busy && Date.now() - lastInput > 1200) look().catch(() => {}); }, 2000);
  A.on("autosave", (x) => { on = !!x; bump(); }); A.on("autosave-now", () => { if (on && Date.now() - lastSave > 1500) auto(); });
  A.on("check", async () => { try { if (!drawing) await look(); } catch (e) {} A.flushed(!isDirty()); });
  A.on("flush", async () => { if (busy) await busy; A.flushed(await auto(true)); });
  // Drawings left by a window that closed by itself.
  let offer: any = null; if (drawing && !f) { const open = new Set((S.others || []).map(t => t.id)), all = (await db.collection(`draw`).get()).docs.map(d => ({ id: d.id, ...d.data() })).filter(d => String(d.id).startsWith(`${k}~`) && !open.has(String(d.id).split("~")[1])).sort((a, b) => String(b.at).localeCompare(String(a.at))); offer = all[0] || null; }
  let round = 0; const takeBack = async () => { const o = offer; offer = null; const d = JSON.parse(o.json); recovered = { src: tab.src }; tab.src = ""; tab.booted = false; tab.open = k === "net" ? { net: d, name: "", from: null } : { file: new File([o.json], `${o.name || "Diagram"}.diagram.json`), from: null, app: "diagram" }; round++; bump(); setTimeout(() => db.doc(`draw/${o.id}`).delete(), 4000); };

  let last = ""; setInterval(() => { if (recovered && tab.src) recovered = null; const s = { name: tab.name === DEF.pdf ? "" : tab.name, dirty: isDirty(), saved: savedAt }, j = JSON.stringify(s); if (j !== last) { last = j; A.state(s); } }, 250);
  const save = (then) => { if (!tab.api.save) return; tab.api.onSaved = then; tab.api.onCancel = () => { tab.api.onSaved = null; }; tab.api.save(); };
  A.on("save-close", () => save(async () => { if (drawing) await db.doc(KEPT + id).delete(); await new Promise(z => setTimeout(z, 400)); await look(); if (more || (!drawing && tab.dirty)) return W.__say("Saved. Another document open in this window still has unsaved changes: save it too, then close."); A.close(); })); A.on("save-now", () => save(() => {})); A.on("discard", () => { recovered = null; latest = null; db.doc(KEPT + id).delete(); try { tab.api.discard && tab.api.discard(); } catch (e) {} });
  if (k === "word") { W.__saved = (n, d, b) => remember(n, d, b); if (f && !f.fresh && f.bytes) remember(f.name, f.folder || "", new Uint8Array(f.bytes)); }
  let tool = ""; const setTool = (t) => { tool = t; bump(); setTimeout(() => window.dispatchEvent(new Event("resize")), 30); }; A.on("tool", (t) => setTool(t));
  // Sumbook's rules are looked at after each change, so a broken one is told even when the tools are closed.
  let broken: string[] = []; if (k === "grid") setInterval(async () => { if (busy || Date.now() - lastInput < 700 || document.hidden) return; const l = (await rulesNow().catch(() => [])).filter(r => r.ok !== true).map(r => r.name.trim()); if (JSON.stringify(l) !== JSON.stringify(broken)) { broken = l; bump(); } }, 1500);
  A.on("talio", (a) => { if (tab.api.talio) tab.api.talio(a); });
  window.addEventListener("message", (e) => { if (e.origin === location.origin && e.data && e.data.type === "aegis:picked") picked(e.data.files); });
  // A message goes by itself: after 5 seconds, longer for a long one; "Making…" and "Reading…" stay until the work is done.
  let said = "", since = 0; setInterval(() => { const n = document.querySelector("#pcNote,#dcNote,#ncNote") as HTMLElement | null, t = n ? n.innerText : ""; if (t !== said) { said = t; since = Date.now(); return; }
    if (n && !/…\s*$/.test(t.trim()) && !n.matches(":hover") && Date.now() - since > 5000 + t.length * 30) { const b = n.querySelector("button[aria-label]") as HTMLElement | null; if (b) b.click(); } }, 400);
  function Page() { useLive(); return <><Suspense fallback={null}><Screen key={round} k={k} tab={tab} />{sw && k !== "deck" && !S.maker && <button type="button" id="agAuto" style={{ marginTop: sw.y }} role="switch" aria-checked={on} data-app={k} data-dark={sw.dark ? "1" : undefined} title={on ? "AutoSave is on: changes are saved to the file by themselves" : "AutoSave is off"} onClick={() => A.setAutosave(!on)}>AutoSave <i /></button>}{k === "word" && sw && !tool && <button type="button" id="agTools" data-dark={sw.dark ? "1" : undefined} title="Build from questions, check details, two languages, paragraph history" onClick={() => setTool("build")}>Quill Tools</button>}{k === "grid" && sw && !tool && <button type="button" id="agTools" data-app="grid" data-dark={sw.dark ? "1" : undefined} title="Why is this number, rules to keep, drafts, receipts to rows" onClick={() => setTool("why")}>Sumbook Tools</button>}{k === "grid" && sw && broken.length > 0 && tool !== "rules" && <button type="button" id="agRule" onClick={() => setTool("rules")}>{broken.length === 1 ? `Rule to look at: ${broken[0]}` : `${broken.length} rules to look at`}</button>}
    {k === "deck" && sw && !tool && <button type="button" id="agTools" data-app="deck" title="Who sees what, languages, talk time, small text" onClick={() => setTool("who")}>Stage Tools</button>}{k === "deck" && <Clock />}{k === "net" && !tool && !S.maker && <button type="button" id="agTools" data-app="net" title="What if it fails, change plan, compare with the real network" onClick={() => setTool("fails")}>Netprint Tools</button>}{tool && k === "net" && <NetprintTools tool={tool} tab={tab} onPick={setTool} onClose={() => setTool("")} />}{k === "diagram" && !tool && !S.maker && <button type="button" id="agTools" data-app="diagram" title="Run the process, compare versions, floor plan in 3D" onClick={() => setTool("run")}>Blueprint Tools</button>}{tool && k === "diagram" && <BlueprintTools tool={tool} tab={tab} onPick={setTool} onClose={() => setTool("")} />}{tool && k === "deck" && <StageTools tool={tool} tab={tab} onPick={setTool} onClose={() => setTool("")} />}{tool && k === "word" && <QuillTools tool={tool} tab={tab} onPick={setTool} onClose={() => setTool("")} />}{tool && k === "grid" && <SumbookTools tool={tool} tab={tab} onPick={setTool} onClose={() => setTool("")} />}{toast && <div id="agNote" role="status">{toast}<button type="button" aria-label="Close" onClick={() => { toast = ""; bump(); }}>✕</button></div>}
    {offer && <div id="agDraft" role="status"><span>Unsaved work from {new Date(offer.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}: <b>{offer.name}</b></span><button type="button" id="agDraftOpen" onClick={takeBack}>Open it</button><button type="button" id="agDraftDrop" onClick={() => { const o = offer; offer = null; db.doc(`draw/${o.id}`).delete(); bump(); }}>Discard</button></div>}{S.maker && <div style={{ position: "fixed", inset: 0, zIndex: 200, background: "#fff" }}><Screen key={S.maker.id} k={S.maker.app} tab={S.maker} />
    <button type="button" id="makerClose" onClick={() => { S.maker = null; bump(); }} style={{ position: "fixed", right: 170, top: 7, zIndex: 210, height: 30, padding: "0 14px", borderRadius: 8, border: "1px solid #CBD5E1", background: "#fff", font: "600 13px system-ui", cursor: "pointer" }}>Back to PDF</button></div>}</Suspense></>; }
  createRoot(document.getElementById("root")!).render(<Page />);
})();
