// Builds offline/editor (the editor screens the offline apps show) from Talio's own source.
//   node offline/build-editor.mjs [path to Talio-Enterprise-Suite, with npm ci done]     (default: ../Talio-Enterprise-Suite)
import { createRequire } from "module"; import { execSync } from "child_process"; import fs from "fs"; import path from "path"; import { fileURLToPath, pathToFileURL } from "url";
const HERE = path.dirname(fileURLToPath(import.meta.url)), TOP = path.resolve(process.argv[2] || path.join(HERE, "..", "..", "Talio-Enterprise-Suite")), SRC = path.join(TOP, "src"), OWN = path.join(HERE, "src");
process.chdir(TOP); // Tailwind reads its settings and the source from here
const req = createRequire(path.join(TOP, "package.json")), load = async (n) => import(pathToFileURL(req.resolve(n)).href);
const { build, loadConfigFromFile } = await import(pathToFileURL(path.join(TOP, "node_modules/vite/dist/node/index.js")).href), react = (await load("@vitejs/plugin-react")).default;
// Talio files replaced by the offline ones.
const SWAP = { "pdf/store": "store.ts", "pdf/doctabs": "doctabs.ts", "paperless/handoff": "off.tsx", "paperless/Paperless": "off.tsx", "suitcase/History": "off.tsx", "suite/Suite": "off.tsx", "suite/systems": "off.tsx", "lib/mail": "off.tsx", "lib/appuse": "off.tsx", "procurement/ProImport": "off.tsx", "tassist": "off.tsx",
  ...Object.fromEntries(["sbhost", "oneid", "pwreset", "storage", "applicant", "welcome", "hoteldata", "offline", "userprefs"].map(f => [`lib/${f}`, "off.tsx"])) };
// Small changes to Talio's screens. A change that no longer fits stops the build, so nothing left out can come back unseen.
const EDIT = [
  ["pdf/CraftHost.tsx", `placeholder="Folder (empty: My Documents)" />`, `placeholder="Folder (empty: Documents › Aegis)" /><button type="button" id="gcPick" className="h-9 px-3 rounded-lg ring-1 ring-slate-300 dark:ring-slate-600 text-xs font-bold" onClick={async () => { const l = await (window as any).aegis.pickFolder(); if (l !== null) setFolder(l); }}>Choose a folder on this {(globalThis as any).__pc}…</button>`],
  ["pdf/CraftHost.tsx", `<FolderOpen className="w-4 h-4 text-sky-600" />My Documents</p>`, `<FolderOpen className="w-4 h-4 text-sky-600" />This {(globalThis as any).__pc}{folder ? "" : ": Documents › Aegis"}</p>`],
  // Save to PC / Save to Mac: the computer's own Save window (main.js).
  ["pdf/CraftHost.tsx", `const w: any = window;\n  try {`, `return (window as any).aegis.saveTo(files.map(f => ({ name: f.name, bytes: new Uint8Array(f.bytes) }))); const w: any = window;\n  try {`],
  ["pdf/CraftHost.tsx", `Save to PC…</button>`, `Save to {(globalThis as any).__pc}…</button>`],
  ["pdf/CraftHost.tsx", `Save a copy to this PC or download it now.`, `You can also save a copy anywhere on this {(globalThis as any).__pc}.`],
  ["diagram/SaveAs.tsx", `This computer (download)`, `Choose where on this {(globalThis as any).__pc}…`],
  ["diagram/SaveAs.tsx", `useState("docs")`, `useState("pc")`],
  ["diagram/SaveAs.tsx", `await onSave(fmt, safeName(fn), single && !scopes ? "current" : scope, picture && (L.on || fmt === "pdf") ? L : null, where === "pc" ? { pc: true } : null);`, `const at = where === "pc" ? await (window as any).aegis.pickSave({ name: \`\${safeName(fn)}.\${fmt}\` }) : null; if (where === "pc" && !at) { setBusy(false); return; }
      await onSave(fmt, at ? at.name : safeName(fn), single && !scopes ? "current" : scope, picture && (L.on || fmt === "pdf") ? L : null, at ? { docs: true, folder: at.folder } : null);`],
  ["diagram/SaveAs.tsx", `"It's saved on this computer, in your downloads." : "It's kept in My Documents; Download then saves it to this computer."`, `"You choose the folder and name next." : "It's saved in Documents › Aegis."`],
  ["netcraft/NetCraft.tsx", `A drawing from My Documents or this computer.`, `A drawing on this computer.`],
  // Making a PDF of a Word, Excel or PowerPoint file doesn't close PdfCraft here, so unsaved work is no reason to refuse.
  ["pdf/HostTools.tsx", "if (dirty) { setErr(`PDF closes", "if (dirty && !S.offlineApp) { setErr(`PDF closes"],

  // ---- Paperless, email and the other apps (off.tsx, main.js) ----
  ["pdf/CraftHost.tsx", `const toPaperless = async (action) => {`, `const toPaperless = async (action) => { if (k === "pdf" && action === "signSelf") { setNote("Choose or draw your signature, then click where it goes."); try { await frame.current.contentWindow[P].execute("sign.fill.signature", {}); } catch (e) { setNote("Open a PDF first, then choose Sign Myself."); } return; }`],
  ["pdf/CraftHost.tsx", `if (dirty && !(await askConfirm(\`\${C.a}\${C.b} has unsaved changes. The PDF sent`, `if (dirty && !S.offlineApp && !(await askConfirm(\`\${C.a}\${C.b} has unsaved changes. The PDF sent`],
  ["pdf/CraftHost.tsx", `const act = plGrab.current; plGrab.current = null;\n        if (m.id) w.postMessage({ type: \`\${P}:saved\`, id: m.id }, org);`, `const act = plGrab.current; plGrab.current = null; setNote(""); notSaved.current();\n       `], // handing a copy over doesn't save the file, though PdfCraft thinks so
  ["pdf/CraftHost.tsx", `setOcrPdf({ file: new Blob([new Uint8Array(m.bytes)], { type: "application/pdf" }), name: nm, k: Date.now() });\n        if (m.id) w.postMessage({ type: \`\${P}:saved\`, id: m.id }, org); }`, `setOcrPdf({ file: new Blob([new Uint8Array(m.bytes)], { type: "application/pdf" }), name: nm, k: Date.now() }); notSaved.current(); }`],
  ["pdf/CraftHost.tsx", `if (!tab) release(); sendToPaperless(new File([bytes]`, `setNote(""); await sendToPaperless(new File([bytes]`],
  ["pdf/CraftHost.tsx", `if (a === "pl.requests") {`, `if (a === "pl.requests") return (await import("../paperless/handoff") as any).paperlessRequests(); if (k === "pdf" && a === "pdf.email") return toPaperless("email"); if (a === "pl.requests") {`],
  ["pdf/CraftHost.tsx", `setNote("Sending the open PDF to Paperless…");`, `setNote(action === "email" ? "Getting the PDF ready…" : "Sending the open PDF to Paperless…");`],
  ["pdf/CraftHost.tsx", `if (a === "pdf.email") { setNote(""); return setMailPdf({ file, to: "", subject: base, text: "" }); }`, `if (a === "pdf.email") { setNote(""); return (await import("../paperless/handoff") as any).mailPdf(file); }`],
  ["pdf/CraftHost.tsx", `S.craftBack = null; return openCraft("pdf"); }`, `S.craftBack = null; setNote(""); return openCraft("pdf"); }`],
  ["pdf/CraftHost.tsx", `if (!(await askConfirm(\`Send \${list.length} email`, `return (await import("../paperless/handoff") as any).mailMany(list.map(r => { r0 = r; return { to: String(r[col]).trim(), subject: fill(subject), text: fill(body) }; })); if (!(await askConfirm(\`Send \${list.length} email`],
  ["pdf/OfficeTabs.tsx", `if (a === "pl.requests") {`, `if (a === "pl.requests") return (await import("../paperless/handoff") as any).paperlessRequests(); if (a === "pl.requests") {`],
  ["pdf/OfficeTabs.tsx", `{ leave(); return sendToPaperless(file,`, `{ setNote(""); return sendToPaperless(file,`],
  ["pdf/OfficeTabs.tsx", `if (a === "pdf.email") { setNote(""); return setMail({ file, to: "", subject: file.name.replace(/\\.pdf$/i, ""), text: "" }); }`, `if (a === "pdf.email") { setNote(""); return (await import("../paperless/handoff") as any).mailPdf(file); }`],
  ["pdf/OfficeTabs.tsx", `leave(); return openPdf(file,`, `setNote(""); return openPdf(file,`],
  ["pdf/OfficeTabs.tsx", `if (readSet(app).open) { leave(); openPdf(kept); }`, `if (readSet(app).open) { setNote(""); openPdf(kept); }`],

  // ---- AutoSave: to the file itself when it has a place, else a copy kept in the app and offered back (main.tsx runs it) ----
  ["pdf/CraftHost.tsx", `const plGrab = useRef(null), toPlRef = useRef(null);`, `const plGrab = useRef(null), toPlRef = useRef(null), autoReq = useRef(null), engDirty = useRef(false), autoAgain = useRef(false), notSaved = useRef(null); notSaved.current = () => { if (!dirtyRef.current && !engDirty.current) return; unsaved.current = true; autoAgain.current = true; setDirty(true); };
  const settle = async (nm, fresh = false, auto = false) => { const key = await activeKey(), h = homes.current.get(key); if (h && !fresh && [h.was, h.to.name].some(z => String(z).toLowerCase() === nm.toLowerCase())) { origin.current = { ...h.to }; return h.to.name; }
    // Stage calls B.pptx, opened with its own Open button, B.deckcraft until it is first saved.
    if (k === "deck" && /\\.deckcraft$/i.test(nm) && !/^Presentation\\s*\\d+\\./i.test(nm)) { const p = (window as any).__placeOf(nm.replace(/\\.deckcraft$/i, ".pptx")); if (p && p !== "?") { origin.current = { ...p }; if (auto) return p.name; return nm; } }
    settle0(nm); return nm; };
  const settle0 = (nm) => { const o: any = origin.current || {}, p = (window as any).__placeOf(nm); if (p === "?") origin.current = ({ kind: "docs", folder: "", name: nm, fresh: true } as any); else if (p && !(o.name && !o.fresh && String(o.name).toLowerCase() === nm.toLowerCase())) origin.current = { ...p }; };
  // An app can have several documents open in its window. docsNow lists them; toDoc shows one. A document is known by the app's
  // own number for it, never by its name alone: Sumbook calls every new workbook Book1.
  const docsNow = async () => { try { const api = frame.current.contentWindow[P], u = await (k === "pdf" ? api.docInspect({}) : api.uiInspect({})), x = u && u.result !== undefined ? u.result : u;
      if (k === "grid") return (x.windows || []).filter((q, i, l) => l.findIndex(z => z.doc === q.doc) === i || q.active).map(q => ({ key: "d" + q.doc, go: ["window.activate", { doc: q.doc }], dirty: !!q.dirty, active: !!q.active }));
      if (k === "deck") { const i = await api.execute("file.info", {}).catch(() => ({})), n = (x.documents || []).findIndex(q => i.path ? q.path === i.path : q.title === i.title); return (x.documents || []).map((q, j) => ({ key: "d" + (q.path || q.title), go: ["window.next", { index: j }], dirty: !!q.dirty, active: j === n })); }
      return (x.documents || []).map(q => ({ key: "d" + (q.id ?? q.doc), go: k === "word" ? ["view.switchWindows", { id: q.id }] : null, dirty: !!q.dirty, active: !!q.active })); } catch (e) { return []; } };
  const activeKey = async () => ((await docsNow()).find(d => d.active) || ({} as any)).key || "";
  const toDoc = async (d) => { const api = frame.current.contentWindow[P]; if (d.go) await api.execute(d.go[0], d.go[1]); else for (let i = 0; i < 60 && (await activeKey()) !== d.key; i++) { await api.execute("view.next_tab", {}); await new Promise(z => setTimeout(z, 60)); } await new Promise(z => setTimeout(z, 350)); };
  // homes: where a document first saved here went, though the app still uses its own first name for it. kept: documents whose
  // latest work is only in the app's recovery copy.
  const homes = useRef(new Map()), kept = useRef(new Set()), dkOf = (key) => \`\${dk}x\${String(key).replace(/[^A-Za-z0-9]/g, "")}\`;
  const nameIt = async (to, was) => { const key = await activeKey(); kept.current.delete(key); dropDraft(dkOf(key)); if (String(to.name).toLowerCase() === String(was).toLowerCase()) return;
    if (key) homes.current.set(key, { was, to: { kind: "docs", folder: to.folder || "", name: to.name } }); if (k === "word" && extOf(to.name) === "docx") try { await frame.current.contentWindow[P].execute("file.rename", { name: to.name }); } catch (x) {} };
  const autoSave = (force = false) => new Promise((done) => { const api = frame.current && frame.current.contentWindow && frame.current.contentWindow[P];
    if (!api || !api.execute || !dirtyRef.current) return done(!dirtyRef.current); if (autoReq.current || saveReqRef.current || capture.current || plGrab.current || ocrGrab.current || readOnly.current) return done(false); if (!force && !engDirty.current && !autoAgain.current) return done(false);
    const end = (ok) => { if (autoReq.current !== end) return; clearTimeout(t); autoReq.current = null; autoAgain.current = ok === "again"; done(ok === true); }, t = setTimeout(() => end("again"), 25000); autoReq.current = end;
    Promise.resolve(api.execute("file.save", {})).catch(() => end("again")); });
  const autoTake = async (m, w, org) => { const end = autoReq.current, nm = String(m.name || ""), bytes = new Uint8Array(m.bytes), as = await settle(nm, !!m.saveAs, true), key = await activeKey(); const o: any = origin.current || {}, own = (!m.saveAs || as !== nm) && o.kind === "docs" && o.name && !o.fresh && String(o.name).toLowerCase() === as.toLowerCase(), e = extOf(as);
    try { if (own && k === "pdf") { await saveDoc(new File([bytes], nm, { type: "application/pdf" }), { folder: o.folder || "" }); if (m.id) w.postMessage({ type: \`\${P}:saved\`, id: m.id }, org); unsaved.current = false; setDirty(engDirty.current); kept.current.delete(key); dropDraft(dkOf(key)); return end(true); }
      if (own && (k === "grid" ? SHEET_FORMATS : k === "deck" ? DECK_FORMATS : WORD_FORMATS).some(x => x[0] === e && x[6])) return setSaveReq({ auto: end, as: false, preset: null, name: nm, asName: as, bytes, vba: k === "grid" ? await hasVba() : false });
      const ok = await saveDraft(dkOf(key), nm, bytes, null); if (ok) kept.current.add(key); unsaved.current = true; setDirty(true); engDirty.current = false; end(ok ? false : "again"); }
    catch (x) { unsaved.current = true; setDirty(true); end("again"); } };
  // Every document in the window: the one on screen, then each other one with unsaved work, and back.
  const autoAll = async (force) => { let ok = await autoSave(force); const l = await docsNow(), back = l.find(d => d.active); for (const d of l.filter(x => x.dirty && !x.active)) { await toDoc(d); ok = !!(await autoSave(true)) && ok; } if (back && (await activeKey()) !== back.key) await toDoc(back); return ok; };
  const more = async () => { const l = await docsNow(), have = new Set(l.map(d => d.key)); for (const x of [...kept.current]) if (l.length && !have.has(x)) { kept.current.delete(x); dropDraft(dkOf(x)); } return { others: l.some(d => d.dirty && !d.active), kept: kept.current.size > 0 }; };
  const autoTakeRef = useRef(null), settleRef = useRef(null), autoSaveRef = useRef(null), saveReqRef = useRef(null); autoTakeRef.current = autoTake; settleRef.current = settle; autoSaveRef.current = autoAll; const moreRef = useRef(null), dropAll = useRef(null); moreRef.current = more; dropAll.current = () => { kept.current.forEach(x => dropDraft(dkOf(x))); kept.current.clear(); }; saveReqRef.current = saveReq;`],
  ["pdf/CraftHost.tsx", `else if (t === "dirty") setDirty(!!m.dirty || unsaved.current);`, `else if (t === "dirty") { engDirty.current = !!m.dirty; setDirty(!!m.dirty || unsaved.current); }`],
  ["pdf/CraftHost.tsx", `      // Opened read-only (someone else has the shared file open)`, `      else if (t === "save" && m.bytes && !m.export && autoReq.current && !(typeof m.id === "string" && m.id.startsWith("tool:"))) autoTakeRef.current(m, w, org);\n      // Opened read-only (someone else has the shared file open)`],
  ["pdf/CraftHost.tsx", `const pre = presetRef.current; presetRef.current = null;\n`, `const pre = presetRef.current; presetRef.current = null; const asName = await settleRef.current(String(m.name || ""), !!m.saveAs);\n`],
  ["pdf/CraftHost.tsx", `setSaveReq({ as: !!m.saveAs,`, `setSaveReq({ asName, as: !!m.saveAs,`],
  ["pdf/CraftHost.tsx", `quick && own.kind === "docs" ? own.folder || "" : LAST.folder`, `own && own.name && own.kind === "docs" ? own.folder || "" : LAST.folder`],
  // The name to save as is the file's; the bytes keep the app's own name, which says their format.
  ["pdf/CraftHost.tsx", `base0 = req.name.replace(`, `base0 = (req.asName || req.name).replace(`],
  ["pdf/CraftHost.tsx", `ext0 = ((String(req.name).match(`, `ext0 = ((String(req.asName || req.name).match(`],
  ["pdf/CraftHost.tsx", `String(own.name).toLowerCase() === String(req.name).toLowerCase() && own.kind === "docs"`, `String(own.name).toLowerCase() === String(req.asName || req.name).toLowerCase() && own.kind === "docs"`],
  ["pdf/CraftHost.tsx", `if (pre) presetRef.current = null;\n        const name = pre ? \`\${String(pre.name).replace(/\\.pdf$/i, "")}.pdf\` : String(m.name || "document"),`, `if (pre) presetRef.current = null; if (!m.export) await settleRef.current(String(m.name || ""));
        // A PDF with no place yet, or Save As: the computer's own Save window.
        const oo: any = origin.current || {}, at = !m.export && !pre && (m.saveAs || oo.fresh || String(oo.name || "").toLowerCase() !== String(m.name || "").toLowerCase()) ? await (window as any).aegis.pickSave({ name: String(m.name || "document.pdf").replace(/(\\.pdf)?$/i, ".pdf"), folder: oo.folder || "" }) : undefined;
        if (at === null) { setNote("Not saved."); cancelHook(); return; } if (at) origin.current = ({ kind: "docs", folder: at.folder, name: "", fresh: true } as any);
        const name = at ? \`\${at.name}.pdf\` : pre ? \`\${String(pre.name).replace(/\\.pdf$/i, "")}.pdf\` : String(m.name || "document"),`],
  ["pdf/CraftHost.tsx", `setNote(msg); dropDraft(dk); if (leaving.current)`, `unsaved.current = false; setDirty(engDirty.current); setNote(msg); nameIt({ name: file.name, folder: og.folder || "" }, m.name || ""); if (leaving.current)`],
  ["pdf/CraftHost.tsx", `takeOrigin(origin.current); try { const g = k === "grid"`, `takeOrigin(origin.current); if (k === "word" || k === "deck") await (window as any).__fontsFirst(o.buf); try { const g = k === "grid"`],
  ["pdf/CraftHost.tsx", `if (!(o && o.buf) && k !== "pdf") (tab`, `if (!(o && o.buf)) (tab`],
  ["pdf/CraftHost.tsx", `if (k === "pdf") return; const t = setInterval(async () => { if (!dirtyRef.current`, `if (S.offlineApp) return; const t = setInterval(async () => { if (!dirtyRef.current`],
  ["pdf/CraftHost.tsx", `tab.api.discard = () => { dropDraft(dk); };`, `tab.api.discard = () => { dropDraft(dk); dropAll.current(); }; tab.api.more = () => moreRef.current(); tab.api.notSaved = () => notSaved.current(); tab.api.auto = (force) => autoSaveRef.current(force);`],
  ["pdf/CraftHost.tsx", `if (!dirtyRef.current && k !== "pdf") return savedHook();`, `await new Promise(z => setTimeout(z, 120)); if (!dirtyRef.current && !engDirty.current && k !== "pdf") return savedHook();`], // an edit made just before Save
  ["pdf/CraftHost.tsx", `onClose={(msg, saved, to) => { setSaveReq(null); if (msg) setNote(msg);`, `onClose={(msg, saved, to) => { const au = saveReq.auto; setSaveReq(null); if (msg && !au) setNote(msg);`],
  ["pdf/CraftHost.tsx", `unsaved.current = !saved; if (saved) setDirty(false); else setDirty(true);`, `unsaved.current = !saved; if (saved) setDirty(engDirty.current); else setDirty(true); if (au) { if (saved) activeKey().then(x => { if (to && x && saveReq.asName !== saveReq.name) homes.current.set(x, { was: saveReq.name, to: { ...to } }); kept.current.delete(x); dropDraft(dkOf(x)); }); au(saved ? true : "again"); return; } if (saved && to) nameIt(to, saveReq.name);`],
  ["pdf/CraftHost.tsx", `const go = async () => { setErr(""); const base = name.trim()`, `const go = async () => { if (req.auto && !quick) return onClose("", false); setErr(""); const base = name.trim()`],
  ["pdf/CraftHost.tsx", `if ((quick || pre) && !ran.current && fmtOf(fmt)) { ran.current = true; go(); } }, []);`, `if ((quick || pre || req.auto) && !ran.current) { ran.current = true; go(); } }, []);\n  useEffect(() => { if (req.auto && err) onClose("", false); }, [err]); if (req.auto) return null;`],
  ["pdf/inuse.ts", `!open.has(x.m[1]) && x.d.fid`, `![...open].some(o => x.m[1] === o || x.m[1].startsWith(o + "x")) && x.d.fid`],
  ["pdf/inuse.ts", `bytes.length > 20 * 1024 * 1024`, `bytes.length > 300 * 1024 * 1024`],

  // Blueprint and Netprint: every change is kept for this window (main.tsx __keep) and offered back after a crash; src is
  // the file AutoSave may write to, which is only ever a drawing these apps made or the person has saved here.
  ["diagram/DiagramCraft.tsx", `localStorage.setItem(DRAFT, JSON.stringify({ v: 2, name, theme, pages }));`, `(window as any).__keep(name, { v: 2, name, theme, pages });`],
  ["netcraft/NetCraft.tsx", `localStorage.setItem(DRAFT, JSON.stringify(net));`, `(window as any).__keep(net.name, net);`],
  // Netprint Tools (src/Netprint.tsx) read the network, open another version of it to compare, and draw what the person asks for.
  ["netcraft/NetCraft.tsx", `dt.api.talio = (a) => office.run(a); });`, `dt.api.talio = (a) => office.run(a); dt.api.draw = () => ({ net, change, read: readNet, setView, gallery, side: nhR, setSide: setNhR, fit: () => rfi.current && rfi.current.fitView({ padding: .12, maxZoom: 1.1, duration: 250 }) }); });`],
  // Blueprint Tools (src/Blueprint.tsx) read the drawing and write shape data into it.
  ["diagram/DiagramCraft.tsx", `dt.api.talio = (a) => office.run(a); });`, `dt.api.talio = (a) => office.run(a); dt.api.draw = () => ({ name, pages, cur: curRef.current, setPages, setCur, snapshot, rf }); });`],
  ["diagram/DiagramCraft.tsx", `setName(b2); savedAs.current = b2;`, `setName(b2); savedAs.current = b2; if (dt) dt.src = fn;`],
  ["netcraft/NetCraft.tsx", `setDocName(fn); setDirty(false);`, `setDocName(fn); setDirty(false); if (dt) dt.src = fn;`],
  ["diagram/DiagramCraft.tsx", `const openFile = async (f, from = null) => { setHome(from);`, `const openFile = async (f, from = null) => { if (dt && dt.booted && pages.some(p => p.nodes.length)) { setOpen(false); return (window as any).aegis.newWindow({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()), ...(from ? { folder: from.folder || "" } : {}) }); } if (dt) { dt.booted = true; dt.src = ""; } setHome(from);`],
  ["diagram/DiagramCraft.tsx", `if (r.app !== "DiagramCraft") return setNote(`, `if (r.app === "DiagramCraft" && dt && from && !from.fresh && /\\.vsdx$/i.test(f.name)) dt.src = f.name;\n        if (r.app !== "DiagramCraft") return setNote(`],
  ["diagram/DiagramCraft.tsx", `if (f) openFile(f); };`, `if (f) openFile(f, await (window as any).__from(f)); };`],
  ["netcraft/NetCraft.tsx", `if (r.app !== "NetCraft" || !j) {`, `if (dt) dt.made = r.app === "NetCraft" && !!j; if (r.app !== "NetCraft" || !j) {`],
  ["netcraft/NetCraft.tsx", `if (openInTab(j, f.name, from)) return;`, `if (openInTab(j, f.name, from)) return; if (dt) dt.src = from && !from.fresh && dt.made && /\\.vsdx$/i.test(f.name) ? f.name : "";`],
  ["netcraft/NetCraft.tsx", `if (o.name) sharedCheck(o.from || null, o.name); }`, `if (dt && o.from && !o.from.fresh && /\\.vsdx$/i.test(o.name || "")) dt.src = o.name; }`],
  ["netcraft/NetCraft.tsx", `if (f) openFile(f); }} />`, `if (f) (window as any).__from(f).then(at => openFile(f, at)); }} />`],
  // A drawing with no place yet: the computer's own Save window. A drawing made elsewhere is saved the same way the first
  // time, so a Visio file is never turned into ours without the person seeing it.
  ["diagram/DiagramCraft.tsx", `const save = async (pre = null) => {`, `const save = async (pre = null) => { if (!pre && dt && (!home || !dt.src)) { pre = await (window as any).aegis.pickSave({ name: \`\${safeName(name, "Diagram")}.vsdx\`, folder: (home && home.folder) || "" }); if (!pre) return setNote("Not saved."); }`],
  ["netcraft/NetCraft.tsx", `const save = async (pre = null) => {`, `const save = async (pre = null) => { if (!pre && dt && (!home || !dt.src)) { pre = await (window as any).aegis.pickSave({ name: \`\${safeName(net.name, "Network")}.vsdx\`, folder: (home && home.folder) || "" }); if (!pre) { setNote("Not saved."); return false; } }`],
  // "saved in My Documents › Desktop (this computer)" is said as "saved in Desktop" (src/main.tsx, __place).
  ...["pdf/CraftHost.tsx", "diagram/DiagramCraft.tsx", "netcraft/NetCraft.tsx"].map(f => [f, `<span>{note}</span>`, `<span>{(globalThis as any).__place(note)}</span>`]),
];
const used = new Set();
const offline = { name: "aegis-offline", enforce: "pre",
  resolveId(id, from) { if (id.startsWith("@talio/")) { const p = path.join(SRC, id.slice(7)); for (const e of ["", ".ts", ".tsx"]) if (fs.existsSync(p + e) && fs.statSync(p + e).isFile()) return p + e; return null; }
    if (from && id.startsWith(".") && from.startsWith(SRC)) { const rel = path.relative(SRC, path.resolve(path.dirname(from), id)).replaceAll("\\", "/").replace(/\.tsx?$/, ""); if (SWAP[rel]) return path.join(OWN, SWAP[rel]); }
    if (from && from.startsWith(OWN) && !id.startsWith(".") && !path.isAbsolute(id)) return this.resolve(id, path.join(SRC, "main.tsx"), { skipSelf: true }); },
  // What Talio calls My Documents is, here, the folder Documents › Aegis on this computer: the screens say so.
  transform(code, id) { let out = code; EDIT.forEach(([f, a, b], i) => { if (id.split("?")[0] === path.join(SRC, f) && out.includes(a)) { out = out.replace(a, () => b); used.add(i); } }); if (/\.tsx?$/.test(id.split("?")[0]) && !id.includes("node_modules")) out = out.replaceAll("My Documents", "Documents › Aegis").replaceAll("My files", "Documents › Aegis").replaceAll("AI isn't available in this view. Open Talio inside claude.ai to use it.", "AI needs Talio online: it can't run on this computer by itself."); return out === code ? null : { code: out, map: null }; } };
// Talio's own fix for libraries that clash with its frozen Object.prototype (vite.config.ts, talio-override-fix).
const conf = await loadConfigFromFile({ command: "build", mode: "production" }, path.join(TOP, "vite.config.ts")), fix = (conf.config.plugins || []).flat().find(p => p && p.name === "talio-override-fix");
if (!fix) { console.error("vite.config.ts no longer has talio-override-fix."); process.exit(1); }
const git = (c) => { try { return execSync(c, { cwd: TOP }).toString().trim(); } catch { return ""; } };
await build({ configFile: false, root: OWN, base: "./", plugins: [offline, react(), fix], css: { postcss: TOP }, resolve: { alias: { "@": SRC, "@tassist": path.join(TOP, "supabase/functions/_shared/tassist") } },
  define: { __BUILT_AT__: JSON.stringify(new Date().toISOString()), __COMMIT__: JSON.stringify(git("git rev-parse --short HEAD")), __COMMITS__: '"0"', __SYS_VERSIONS__: "{}", __SHALLOW__: "true", __LIBS__: "{}" },
  build: { target: "es2022", outDir: path.join(HERE, "editor"), emptyOutDir: true, chunkSizeWarningLimit: 1e5 }, logLevel: "warn" });
EDIT.forEach((e, i) => { if (!used.has(i)) { console.error(`${e[0]} has changed: "${e[1].slice(0, 60)}…" isn't there any more. Update EDIT in build-editor.mjs.`); process.exit(1); } });
const page = path.join(HERE, "editor/index.html"); let html = fs.readFileSync(page, "utf8");
html = html.replace("<!--VENDOR-->", `<link rel="stylesheet" href="./vendor/appfonts.css">\n${["xlsx.full.min.js", "jspdf.umd.min.js", "exceljs.min.js"].map(f => `<script src="./vendor/${f}"></script>`).join("\n")}`);
fs.writeFileSync(page, html); fs.writeFileSync(path.join(HERE, "editor/FROM.json"), JSON.stringify({ repository: "srayu2100-max/Talio-Enterprise-Suite", commit: git("git rev-parse HEAD") }, null, 2) + "\n");
console.log("offline/editor ready");
