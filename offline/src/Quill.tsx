// Quill Tools (28 Dec 2026): four things beside the document that a word processor usually can't do by itself. Build from Questions,
// Check Details, Two Languages and Paragraph History. Everything happens on this computer. They work through Quill's own commands
// and on the .docx it saves (docx.ts, check.ts, history.ts), so the engine is as its makers left it.
import { useEffect, useRef, useState } from "react";
import { check, Finding, Para } from "./check.ts";
import { questions, needed, build, sideBySide, sidesOf, parasOf, Ask } from "./docx";
import { historyOf, diff, Snap } from "./history.ts";
const A = (window as any).aegis, say = (t: string) => (window as any).__say(t);
const api = () => { const w = (document.querySelector("#pcFrame") as any)?.contentWindow; if (!w || !w.wordcraft) throw new Error("Quill is still starting. Try again in a moment."); return w.wordcraft; };
const run = async (id: string, p: any = {}) => api().execute(id, p);
const inspect = async () => { try { return await api().docInspect({}); } catch (e) { throw new Error("Open a document first."); } };

// The document's .docx, as it is on screen: Quill is asked to save, and what it hands over is taken here before the window's own Save
// sees it. Nothing is written, and the document stays marked as changed.
let grab: any = null;
window.addEventListener("message", (e) => { const m = e.data; if (!grab || e.origin !== location.origin || !m || m.type !== "wordcraft:save" || !m.bytes || m.export) return; e.stopImmediatePropagation(); const g = grab; grab = null; g({ name: String(m.name || "Document.docx"), bytes: new Uint8Array(m.bytes).slice() }); }, true);
let tabNow: any = null; // Quill takes a copy handed over for a save, so the window is told first that unsaved work is still unsaved.
async function current(): Promise<{ name: string; bytes: Uint8Array }> { await inspect(); if (grab) throw new Error("One moment, then try again.");
  if (tabNow && tabNow.api.notSaved) tabNow.api.notSaved(); const f: any = await new Promise((ok, no) => { const t = setTimeout(() => { grab = null; no(new Error("Quill didn't hand over the document. Try again.")); }, 20000); grab = (x) => { clearTimeout(t); ok(x); }; run("file.save").catch((e) => { clearTimeout(t); grab = null; no(e); }); });
  if (!(f.bytes[0] === 0x50 && f.bytes[1] === 0x4B) || !/\.do[ct][xm]$/i.test(f.name)) throw new Error("Save this as a Word document (.docx) first."); return f; }
const stem = (n: string) => n.replace(/\.[^.]+$/, ""), tidy = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim();
const find = async (l: string[]) => { for (const t of l) { const s = t.split(/[\n\t]/)[0].trim(); if (!s) continue; try { const r = await run("select.text", { text: s.slice(0, 200) }); if (r && r.found === false) continue; return true; } catch (e) {} } say("That text isn't there any more."); return false; };
const Err = ({ t }: { t: string }) => t ? <p role="alert" className="qtErr">{t}</p> : null;

const SAMPLE = `Service Agreement
This Agreement is made on {{Start date: date}} between {{Our company}} (the “Supplier”) and {{Client name}} (the “Client”).
1. Services
The Supplier will provide {{Services: long text}} to the Client.
2. Price
The Client will pay {{Price: money USD}} ({{Price in words}} US dollars), {{How it is paid: Once / Monthly / Yearly}}.
[[If Deposit]]
3. Deposit
The Client will pay a deposit of {{Deposit amount: money USD}} before the work starts.
[[Otherwise]]
3. Deposit
No deposit is needed.
[[End]]
4. Ending the Agreement
Either the Supplier or the Client may end this Agreement with {{Days of notice: number}} days of notice.
Signed for the Client: {{Client name}}`;

function Build() { const [asks, setAsks] = useState<Ask[] | null>(null), [ans, setAns] = useState<Record<string, string>>({}), [err, setErr] = useState(""), [busy, setBusy] = useState(false), src = useRef<any>(null), [nm, setNm] = useState(""), [kind, setKind] = useState("");
  const read = async () => { setErr(""); setBusy(true); try { src.current = await current(); setAsks(await questions(src.current.bytes)); } catch (e) { setErr(e.message); setAsks([]); } setBusy(false); }; useEffect(() => { read(); }, []);
  const [hide, setHide] = useState<string[]>([]); useEffect(() => { let off = false; if (src.current && asks && asks.length) needed(src.current.bytes, ans).then(n => { if (!off) setHide(asks.map(key).filter(x => !n.includes(x))); }).catch(() => setHide([])); return () => { off = true; }; }, [asks, ans]);
  const key = (a: Ask) => a.name.toLowerCase().replace(/\s+/g, " ").trim(), set = (a: Ask, v: string) => setAns(x => ({ ...x, [key(a)]: v }));
  const make = async (e) => { e.preventDefault(); setErr(""); setBusy(true); try { src.current = await current(); const l = await questions(src.current.bytes); setAsks(l); const r = await build(src.current.bytes, l, ans), who = l.find(a => /client|customer|employee|guest|tenant|buyer/i.test(a.name) && ans[key(a)]) || l.find(a => /name/i.test(a.name) && ans[key(a)]) || l.find(a => a.kind === "text" && ans[key(a)]);
      await A.newWindow({ name: `${stem(src.current.name)}${who ? ` - ${tidy(ans[key(who)]).slice(0, 60)}` : " - filled in"}.docx`, bytes: r.bytes }); say(r.empty.length ? `The document is open in a new window. Still empty: ${r.empty.join(", ")}.` : "The finished document is open in a new window. This one stays as it was."); } catch (x) { setErr(x.message); } setBusy(false); };
  const add = async () => { const n = tidy(nm).replace(/[{}[\]:]/g, ""); if (!n) return; try { await run("text.insert", { text: kind === "if" ? `[[If ${n}]]\n\n[[End]]` : `{{${n}${kind ? `: ${kind}` : ""}}}`, ...(kind === "if" ? { paragraphs: true } : {}) }); setNm(""); setTimeout(read, 400); } catch (e) { setErr(e.message); } };
  const sample = async () => { try { await run("file.new"); await run("text.insert", { text: SAMPLE, paragraphs: true }); setTimeout(read, 700); } catch (e) { setErr(e.message); } };
  return <><p className="qtDim">Write the document once, with questions in it. Answer them here and a finished document opens in a new window.</p><Err t={err} />
    {asks && asks.length > 0 && <form onSubmit={make}>{asks.map((a, i) => { if (hide.includes(key(a))) return null; const v = ans[key(a)] || "", p = { id: `qtA${i}`, value: v, onChange: (e) => set(a, e.target.value) }; return <label key={key(a)} className="qtField" htmlFor={p.id}><span>{a.name}{a.kind === "money" && a.unit ? ` (${a.unit})` : ""}</span>
      {a.kind === "long" ? <textarea rows={3} {...p} /> : a.kind === "date" ? <input type="date" {...p} /> : a.kind === "yesno" || a.kind === "choice" ? <select {...p}><option value="">Choose…</option>{(a.kind === "yesno" ? ["Yes", "No"] : a.choices).map(c => <option key={c}>{c}</option>)}</select> : <input {...(a.kind === "money" || a.kind === "number" ? { inputMode: "decimal" as const } : {})} {...p} />}</label>; })}
      <button className="qtGo" id="qtMake" disabled={busy}>{busy ? "Making it…" : "Make the document"}</button></form>}
    {asks && !asks.length && !err && <p className="qtBox">This document has no questions yet. Add one below, or start from an example.</p>}
    <h3>Add a question where the cursor is</h3><div className="qtRow"><input id="qtNew" aria-label="Question" placeholder="Client name" value={nm} onChange={(e) => setNm(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} /><select id="qtKind" aria-label="Kind of answer" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Text</option><option value="long text">Long text</option><option value="date">Date</option><option value="money USD">Money (USD)</option><option value="money LAK">Money (LAK)</option><option value="money THB">Money (THB)</option><option value="number">Number</option><option value="yes/no">Yes or no</option><option value="if">Part to show only if yes</option></select></div>
    <div className="qtRow"><button type="button" id="qtAdd" onClick={add}>Add</button><button type="button" onClick={read} disabled={busy}>Read the document again</button><button type="button" id="qtSample" onClick={sample}>Open an example</button></div>
    <details><summary>What you can write</summary><ul className="qtList"><li><code>{"{{Client name}}"}</code> a question</li><li><code>{"{{Pay: Monthly / Yearly}}"}</code> a choice</li><li><code>{"{{Price in words}}"}</code> the answer to Price, in English words</li><li><code>[[If Deposit]]</code> … <code>[[Otherwise]]</code> … <code>[[End]]</code> parts that come and go</li><li><code>[[If Pay = Yearly]]</code> only for that answer</li></ul></details></>; }

const parasIn = (b: any[]): Para[] => (b || []).map(x => x.type === "table" ? { text: "", table: (x.cells || []).map(r => r.map(c => String(c || ""))) } : { text: String(x.text || "") });
function Check() { const [l, setL] = useState<Finding[] | null>(null), [err, setErr] = useState(""), [skip, setSkip] = useState<string[]>([]);
  const go = async () => { setErr(""); try { setL(check(parasIn((await inspect()).blocks))); } catch (e) { setErr(e.message); } }; useEffect(() => { go(); }, []); const id = (f: Finding) => `${f.kind}|${f.title}`, shown = (l || []).filter(f => !skip.includes(id(f)));
  const fix = async (f: Finding) => { try { await run("edit.replaceAll", { text: f.fix!.from, with: f.fix!.to, matchCase: true, special: false }); setTimeout(go, 300); say(`“${f.fix!.from}” is now “${f.fix!.to}” everywhere. Undo takes it back.`); } catch (e) { setErr(e.message); } };
  return <><p className="qtDim">Looks for amounts, dates, names and references that don't agree with each other. Nothing leaves this computer.</p><Err t={err} /><div className="qtRow"><button type="button" id="qtCheck" onClick={go}>Check again</button></div>
    {l && !shown.length && <p className="qtBox" id="qtClean">Nothing found that disagrees. It can't see everything, so read an important document yourself too.</p>}
    {shown.map((f, i) => <div key={i} className="qtCard"><span className="qtTag">{f.kind}</span><b>{f.title}</b><p>{f.why}</p><div className="qtRow"><button type="button" onClick={() => find(f.find)}>Show</button>{f.fix && <button type="button" onClick={() => fix(f)}>Use “{f.fix.to.length > 24 ? `${f.fix.to.slice(0, 23)}…` : f.fix.to}”</button>}<button type="button" onClick={() => setSkip([...skip, id(f)])}>It's right</button></div></div>)}</>; }

function Two() { const [err, setErr] = useState(""), [busy, setBusy] = useState(false), [rows, setRows] = useState<any[] | null>(null), pick = useRef<HTMLInputElement>(null);
  const make = async (f: File | null) => { setErr(""); setBusy(true); try { const c = await current(); let b: Uint8Array | null = null; if (f) { if (!/\.do[ct][xm]$/i.test(f.name)) throw new Error("Choose a Word document (.docx)."); b = new Uint8Array(await f.arrayBuffer()); } const r = await sideBySide(c.bytes, b); await A.newWindow({ name: `${stem(c.name)} - side by side.docx`, bytes: r.bytes });
      const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`; say(!f ? "The document is open in a new window, with an empty right side for the other language." : `${n(r.pairs, "paragraph", "paragraphs")} matched. ${r.left + r.right ? `${n(r.left + r.right, "has", "have")} nothing beside it (yellow). ` : ""}${r.differ ? `${n(r.differ, "pair has", "pairs have")} different numbers (red). ` : ""}Read it through before you use it.`); } catch (e) { setErr(e.message); } setBusy(false); };
  const look = async () => { setErr(""); try { const t = parasIn((await inspect()).blocks).filter(p => p.table).map(p => p.table!); if (!t.some(x => x.length > 1 && x.every(r => r.length === 2))) throw new Error("This document isn't side by side yet. Make one first."); setRows(sidesOf(t)); } catch (e) { setRows(null); setErr(e.message); } };
  return <><p className="qtDim">Puts this document on the left and the same document in another language on the right, paragraph beside paragraph.</p><Err t={err} />
    <button type="button" className="qtGo" id="qtPick" disabled={busy} onClick={() => pick.current!.click()}>{busy ? "Putting them side by side…" : "Choose the other language…"}</button><input ref={pick} id="qtFile" type="file" accept=".docx,.docm,.dotx" hidden onChange={(e) => { const f = e.target.files![0]; e.target.value = ""; if (f) make(f); }} />
    <div className="qtRow"><button type="button" id="qtBlank" disabled={busy} onClick={() => make(null)}>Leave the right side empty, to write in</button></div>
    <p className="qtDim">Paragraphs are matched by their order, length and numbers. It doesn't translate, and pictures from the other file aren't copied. Both files stay as they are.</p>
    <h3>After you change a side-by-side document</h3><div className="qtRow"><button type="button" id="qtSides" onClick={look}>Check both sides</button></div>
    {rows && !rows.length && <p className="qtBox">Every row has both sides, with the same numbers.</p>}{rows && rows.map((r, i) => <div key={i} className="qtCard"><span className="qtTag">Row {r.row}</span><b>{r.why}</b><p>{r.text.slice(0, 120)}</p><div className="qtRow"><button type="button" onClick={() => find([r.text.slice(0, 60)])}>Show</button></div></div>)}</>; }

// The paragraph the cursor is in, and every paragraph of the document, in the same order as parasOf reads them.
async function where() { const d = await inspect(), path = d.selection && d.selection.anchor && d.selection.anchor.story === "body" ? d.selection.anchor.path : null, all: string[] = []; let at = -1; (d.blocks || []).forEach((b, i) => { if (b.type === "table") (b.cells || []).forEach((r, ri) => r.forEach((c, ci) => String(c || "").split("\n").forEach((t, k) => { if (path && path[0] === i && path[1] === ri && path[2] === ci && (path[3] || 0) === k) at = all.length; all.push(t); }))); else { if (path && path[0] === i) at = all.length; all.push(String(b.text || "")); } }); return { all, at, path }; }
function Past({ tab }: { tab: any }) { const [st, setSt] = useState<any>(null), [err, setErr] = useState(""), last = useRef("");
  const look = async (force = false) => { try { const w = await where(), id = `${w.at}|${w.all[w.at]}|${tab.name}`; if (!force && id === last.current) return; last.current = id; setErr(""); const o = tab.origin && !tab.origin.fresh && tab.origin.name ? tab.origin : (window as any).__placeOf(tab.name); const snaps: Snap[] = o && o !== "?" ? await A.history({ name: o.name || tab.name, folder: o.folder || "" }) : [];
      setSt({ text: w.at < 0 ? "" : w.all[w.at], list: w.at < 0 ? [] : historyOf(w.all, w.at, snaps), saves: snaps.length, from: snaps.length ? Math.min(...snaps.map(s => s.at)) : 0 }); } catch (e) { setErr(e.message); setSt(null); } };
  useEffect(() => { look(true); const t = setInterval(() => look(), 900); return () => clearInterval(t); }, []);
  const when = (n: number) => new Date(n).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  const back = async (t: string) => { try { const w = await where(); if (w.at < 0 || w.all[w.at] !== st.text) throw new Error("The cursor has moved. Click in the paragraph again."); if (t.includes("\n")) throw new Error("This one has more than one line: copy it instead."); const pos = (off: number) => ({ story: "body", path: w.path, off }); await run("select.range", { anchor: pos(0), focus: pos([...w.all[w.at]].length) }); /* the text only: the paragraph itself stays */ await run("text.insert", { text: t, raw: true }); say("The paragraph is as it was. Undo takes it back."); look(true); } catch (e) { setErr(e.message); } };
  return <><p className="qtDim">Click in a paragraph to see how it was at each save on this computer. You can put one back without changing the rest.</p><Err t={err} />
    {st && !st.saves && <p className="qtBox">Nothing is kept for this document yet. Its history starts when it is saved.</p>}{st && st.saves > 0 && <p className="qtDim">{st.saves} {st.saves === 1 ? "save" : "saves"} kept since {when(st.from)}.</p>}
    {st && st.saves > 0 && !st.text.trim() && <p className="qtBox">Click in a paragraph with text.</p>}{st && st.saves > 0 && st.text.trim() && !st.list.length && <p className="qtBox" id="qtSame">This paragraph hasn't changed in the kept saves.</p>}
    {st && st.list.map((h, i) => <div key={i} className="qtCard qtPast"><span className="qtTag">Last saved like this: {when(h.at)}</span><p className="qtDiff">{diff(h.text, i ? st.list[i - 1].text : st.text).map(([k, s], j) => k === "=" ? <span key={j}>{s}</span> : k === "-" ? <del key={j}>{s}</del> : <ins key={j}>{s}</ins>)}</p><div className="qtRow"><button type="button" onClick={() => back(h.text)}>Put this back</button><button type="button" onClick={() => { navigator.clipboard.writeText(h.text).then(() => say("Copied.")); }}>Copy</button></div></div>)}
    {st && st.list.length > 0 && <p className="qtDim"><del>Red</del> was there before the change, <ins>green</ins> came with it.</p>}</>; }

export const TOOLS: [string, string][] = [["build", "Build from Questions"], ["check", "Check Details"], ["two", "Two Languages"], ["past", "Paragraph History"]];
export function QuillTools({ tool, tab, onPick, onClose }: { tool: string; tab: any; onPick: (t: string) => void; onClose: () => void }) { tabNow = tab;
  useEffect(() => { document.body.classList.add("qtOpen"); return () => document.body.classList.remove("qtOpen"); }, []);
  return <aside id="qt" aria-label="Quill Tools" onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}><header><b>Quill Tools</b><button type="button" id="qtClose" aria-label="Close Quill Tools" onClick={onClose}>✕</button></header>
    <nav>{TOOLS.map(([k, n]) => <button key={k} type="button" aria-pressed={k === tool} onClick={() => onPick(k)}>{n}</button>)}</nav><div className="qtBody">{tool === "build" ? <Build /> : tool === "check" ? <Check /> : tool === "two" ? <Two /> : <Past tab={tab} />}</div></aside>; }

// ---- keeping the history ----
// Called with every .docx that is opened or saved: only its paragraphs' text is kept, on this computer (main.js).
export async function remember(name: string, folder: string, bytes: Uint8Array) { if (!/\.do[ct][xm]$/i.test(name) || bytes.length > 40e6) return; try { await A.historyAdd({ name, folder: folder || "", paras: await parasOf(bytes) }); } catch (e) {} }
