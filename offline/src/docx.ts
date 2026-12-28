// Quill Tools, the document side: a .docx is read, changed and written on this computer. Only the text it is asked to change is
// changed; everything else in the file stays as it was.
import { unzip, zip } from "./zip";
import { toWords } from "./words.ts";
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main", XML = "http://www.w3.org/XML/1998/namespace", DOC = "word/document.xml";
const dec = new TextDecoder(), enc = new TextEncoder(), kids = (e: Element, n?: string) => Array.from(e.children).filter(c => c.namespaceURI === W && (!n || c.localName === n)), first = (e: Element | null | undefined, n: string) => e ? kids(e, n)[0] || null : null;
export type Pack = { files: Map<string, Uint8Array>; doc: Document };
const parse = (b: Uint8Array) => { const d = new DOMParser().parseFromString(dec.decode(b), "application/xml"); if (d.getElementsByTagName("parsererror").length) throw new Error("The document is damaged."); return d; };
const write = (d: Document) => enc.encode(new XMLSerializer().serializeToString(d).replace(/^(?!<\?xml)/, '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'));
export async function load(b: Uint8Array): Promise<Pack> { const files = await unzip(b), x = files.get(DOC); if (!x) throw new Error("Save this as a Word document (.docx) first."); return { files, doc: parse(x) }; }
export async function save(p: Pack) { p.files.set(DOC, write(p.doc)); return zip(p.files); }
const body = (p: Pack) => p.doc.getElementsByTagNameNS(W, "body")[0];

// ---- text ----
// A paragraph's text, with the element each letter is in. Text taken out under Track Changes isn't there.
function pieces(p: Element) { const out: { el: Element; text: string; at: number }[] = []; let at = 0; const go = (e: Element) => { for (const c of Array.from(e.children)) { if (c.namespaceURI !== W) { if (/AlternateContent|drawing|pict/.test(c.localName)) continue; go(c); continue; } if (/^(del|moveFrom|pPr|rPr|drawing|pict|object|txbxContent)$/.test(c.localName)) continue;
      const t = c.localName === "t" ? c.textContent || "" : c.localName === "tab" ? "\t" : c.localName === "br" || c.localName === "cr" ? "\n" : c.localName === "noBreakHyphen" ? "-" : null; if (t !== null) { out.push({ el: c, text: t, at }); at += t.length; } else go(c); } }; go(p); return out; }
export const textOf = (p: Element) => pieces(p).map(x => x.text).join("");
// Puts s in place of the letters a to b. It takes the look of the first of them.
function swap(p: Element, a: number, b: number, s: string) { let done = false; for (const x of pieces(p)) { const from = Math.max(a, x.at), to = Math.min(b, x.at + x.text.length); if (from >= to) continue; if (x.el.localName !== "t") { x.el.remove(); continue; }
    x.el.textContent = x.text.slice(0, from - x.at) + (done ? "" : s) + x.text.slice(to - x.at); x.el.setAttributeNS(XML, "xml:space", "preserve"); done = true; } }
// Every paragraph's text in order, those in tables too: what the history keeps.
export async function parasOf(b: Uint8Array): Promise<string[]> { const p = await load(b); return Array.from(body(p).getElementsByTagNameNS(W, "p")).map(textOf); }

// ---- questions ----
// {{Client name}}                 a question. {{Start date: date}}, {{Price: money USD}}, {{People: number}}, {{Pay: Monthly / Yearly}}
// {{Price in words}}              the answer to Price, in English words
// [[If Deposit]] … [[End]]        only when the answer to Deposit is yes; [[If not Deposit]], [[If Pay = Yearly]], [[Otherwise]]
export type Ask = { name: string; kind: "text" | "long" | "date" | "money" | "number" | "yesno" | "choice"; choices: string[]; unit: string };
const FIELD = /\{\{\s*([^{}]{1,200}?)\s*\}\}/g, MARK = /\[\[\s*(if\s+not|if|otherwise|else|end(?:\s*if)?)\b\s*([^[\]]{0,200}?)\s*\]\]/gi, key = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const PARTS = /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/, paragraphs = (d: Document) => Array.from(d.getElementsByTagNameNS(W, "p"));
function askOf(spec: string): Ask { const m = spec.match(/^([^:]+?)\s*(?::\s*(.+))?$/)!, name = m[1].trim(), t = (m[2] || "").trim(), l = t.toLowerCase(); const a = (kind: Ask["kind"], unit = "", choices: string[] = []) => ({ name, kind, choices, unit });
  if (!t) return a("text"); if (l === "date") return a("date"); if (/^(money|amount)\b/.test(l)) return a("money", t.replace(/^\S+\s*/, "").trim().toUpperCase()); if (l === "number") return a("number"); if (/^(yes ?\/ ?no|yes or no)$/.test(l)) return a("yesno"); if (/^(long|long text|paragraph)$/.test(l)) return a("long"); if (t.includes("/")) return a("choice", "", t.split("/").map(x => x.trim()).filter(Boolean)); return a("text"); }
const condOf = (s: string) => { const m = s.match(/^(.+?)\s*(?:=|\bis\b)\s*(.+)$/i); return m ? { name: m[1].trim(), value: m[2].trim() } : { name: s.trim(), value: "" }; };
export async function questions(b: Uint8Array): Promise<Ask[]> { const p = await load(b), out = new Map<string, Ask>(), later: string[] = [];
  const parts = [p.doc, ...[...p.files].filter(([n]) => PARTS.test(n) && n !== DOC).map(([, x]) => parse(x))];
  for (const d of parts) for (const q of paragraphs(d)) { const t = textOf(q), found: [number, () => void][] = [];
    for (const m of t.matchAll(FIELD)) found.push([m.index!, () => { const a = askOf(m[1]); if (/ in words$/i.test(a.name)) return void later.push(a.name.replace(/ in words$/i, "")); const had = out.get(key(a.name)); if (!had) out.set(key(a.name), a); else if (had.kind === "text" && a.kind !== "text") out.set(key(a.name), a); }]);
    for (const m of t.matchAll(MARK)) if (/^if/i.test(m[1]) && m[2]) found.push([m.index!, () => { const c = condOf(m[2]), had = out.get(key(c.name)); if (!c.value) { if (!had) out.set(key(c.name), { name: c.name, kind: "yesno", choices: [], unit: "" }); } else if (!had) out.set(key(c.name), { name: c.name, kind: "choice", choices: [c.value], unit: "" }); else if (had.kind === "choice" && !had.choices.some(x => key(x) === key(c.value))) had.choices.push(c.value); }]);
    found.sort((a, b) => a[0] - b[0]).forEach(f => f[1]()); }
  for (const n of later) if (!out.has(key(n))) out.set(key(n), { name: n, kind: "money", choices: [], unit: "" });
  for (const a of out.values()) if (a.kind === "choice" && a.choices.length === 1) a.choices.push("Other"); return [...out.values()]; }
const MONTHS = "January February March April May June July August September October November December".split(" ");
export function shown(a: Ask, v: string): string { if (!v) return ""; if (a.kind === "date") { const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : v; }
  if (a.kind === "money" || a.kind === "number") { const n = Number(v.replace(/,/g, "")); if (!v.trim() || !isFinite(n)) return v; const s = n.toLocaleString("en-US", a.kind === "money" && n % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 6 }); return a.unit ? `${a.unit} ${s}` : s; } return v; }
// Takes out the parts whose condition isn't met, and the marks themselves.
type Truth = (how: string, cond: string) => boolean;
function prune(d: Document, truth: Truth) {
    // Whole paragraphs and tables between marker lines, wherever the lines are: the body, a table's cell, a header.
    const homes = new Set(paragraphs(d).map(q => q.parentElement!)), lone = (e: Element) => { if (e.localName !== "p") return null; const t = textOf(e).trim(), m = [...t.matchAll(MARK)]; return m.length === 1 && m[0][0] === t ? m[0] : null; };
    for (const h of homes) { const stack: { on: boolean; at: Element }[] = []; const ok = () => stack.every(s => s.on);
      for (const e of kids(h)) { const m = lone(e); if (m) { const w = m[1].toLowerCase(); if (w.startsWith("if")) stack.push({ on: ok() && truth(m[1], m[2]), at: e }); else if (!stack.length) throw new Error(`There is a “${m[0]}” with no [[If …]] before it.`); else if (w.startsWith("end")) stack.pop(); else stack[stack.length - 1].on = !stack[stack.length - 1].on; e.remove(); } else if (stack.length && !ok() && e.localName !== "sectPr") e.remove(); }
      if (stack.length) throw new Error(`“${textOf(stack[stack.length - 1].at).trim()}” has no [[End]].`);
      if (h.localName === "tc" && !kids(h, "p").length) h.appendChild(d.createElementNS(W, "w:p")); }
    for (const q of paragraphs(d)) { for (let n = 0; n < 200; n++) { const t = textOf(q), l = [...t.matchAll(MARK)]; if (!l.length) break; // a condition inside a line
        const e = l.findIndex(m => /^end/i.test(m[1])); if (e < 1) throw new Error(`Check the conditions in this line: “${t.slice(0, 80)}”`); let i = e - 1, o = -1; if (/^(otherwise|else)$/i.test(l[i][1])) { o = i; i--; } if (i < 0 || !/^if/i.test(l[i][1])) throw new Error(`Check the conditions in this line: “${t.slice(0, 80)}”`);
        const z = (m: RegExpMatchArray) => m.index! + m[0].length, yes = truth(l[i][1], l[i][2]); if (yes) { swap(q, o < 0 ? l[e].index! : l[o].index!, z(l[e]), ""); swap(q, l[i].index!, z(l[i]), ""); } else { swap(q, l[e].index!, z(l[e]), ""); swap(q, l[i].index!, o < 0 ? l[e].index! : z(l[o]), ""); } } }
}
const truthOf = (answers: Record<string, string>): Truth => (how, s) => { const c = condOf(s), v = String(answers[key(c.name)] || "").trim(), yes = c.value ? key(v) === key(c.value) : /^(yes|true|1)$/i.test(v) || (!!v && !/^(no|false|0)$/i.test(v)); return /not/i.test(how) ? !yes : yes; };
// The questions that matter with the answers so far: "Deposit amount" isn't asked while Deposit is No.
export async function needed(b: Uint8Array, answers: Record<string, string>): Promise<string[]> { const p = await load(b), out = new Set<string>(), t = truthOf(answers), see: Truth = (how, s) => { out.add(key(condOf(s).name)); return t(how, s); };
  for (const d of [p.doc, ...[...p.files].filter(([n]) => PARTS.test(n) && n !== DOC).map(([, x]) => parse(x))]) { prune(d, see); for (const q of paragraphs(d)) for (const m of textOf(q).matchAll(FIELD)) out.add(key(askOf(m[1]).name.replace(/ in words$/i, ""))); } return [...out]; }
// The finished document. answers: by the question's name in small letters. Also what was left empty.
export async function build(b: Uint8Array, asks: Ask[], answers: Record<string, string>): Promise<{ bytes: Uint8Array; empty: string[] }> {
  const p = await load(b), by = new Map(asks.map(a => [key(a.name), a])), empty = new Set<string>(), val = (n: string) => String(answers[key(n)] || "").trim();
  const truth = truthOf(answers);
  const one = (d: Document) => { prune(d, truth);
    for (const q of paragraphs(d)) {
      for (const m of [...textOf(q).matchAll(FIELD)].reverse()) { const f = askOf(m[1]), w = / in words$/i.test(f.name), a = by.get(key(w ? f.name.replace(/ in words$/i, "") : f.name)) || f, v = val(a.name), s = w ? (v && isFinite(Number(v.replace(/,/g, ""))) ? toWords(Number(v.replace(/,/g, ""))) : v) : shown(a.kind === "text" ? { ...f, name: a.name } : { ...a, unit: f.unit || a.unit }, v); if (!v) empty.add(a.name); swap(q, m.index!, m.index! + m[0].length, s || "__________"); } } };
  one(p.doc); for (const [n, x] of [...p.files]) if (PARTS.test(n) && n !== DOC) { const d = parse(x); one(d); p.files.set(n, write(d)); } return { bytes: await save(p), empty: [...empty] }; }

// ---- two languages ----
type Bit = { el: Element; kind: string; text: string; nums: string; no: string };
const digits = (t: string) => t.replace(/[\u0ED0-\u0ED9]/g, c => String(c.charCodeAt(0) - 0x0ED0)).replace(/[\u0E50-\u0E59]/g, c => String(c.charCodeAt(0) - 0x0E50)), numbers = (t: string) => (digits(t).replace(/^\s*\d{1,3}(?:\.\d+)*[.)]\s/, "").match(/\d[\d,.]*/g) || []).map(n => n.replace(/[.,]+$/, "").replace(/,(?=\d{3}(\D|$))/g, "").replace(/\.(?=\d{3}(\.|$))/g, "")).sort().join(" ");
function bits(p: Pack): Bit[] { return kids(body(p)).filter(e => e.localName === "p" || e.localName === "tbl").map(el => { const text = el.localName === "tbl" ? Array.from(el.getElementsByTagNameNS(W, "p")).map(textOf).join(" ") : textOf(el), pr = first(el, "pPr"), st = first(pr, "pStyle")?.getAttributeNS(W, "val") || ""; return { el, text, nums: numbers(text), no: (digits(text).match(/^\s*(\d{1,3}(?:\.\d+)*)[.):\s]/) || [])[1] || "", kind: el.localName === "tbl" ? "table" : /heading|title/i.test(st) ? "head" : first(pr, "numPr") ? "list" : "p" }; }).filter(b => b.text.trim()); }
// Which paragraph goes with which: in order, by kind, by the numbers in them and by their length.
function pair(a: Bit[], b: Bit[]): [number, number][] { const la = a.reduce((s, x) => s + x.text.length, 0) || 1, lb = b.reduce((s, x) => s + x.text.length, 0) || 1, GAP = -1.1;
  const fit = (x: Bit, y: Bit) => { if ((x.kind === "table") !== (y.kind === "table")) return -9; const r = Math.abs(Math.log((x.text.length / la + 0.002) / (y.text.length / lb + 0.002))); return 1 - Math.min(r, 2.4) + (x.kind === y.kind ? 0.5 : -0.4) + (x.nums || y.nums ? (x.nums === y.nums ? 1.6 : -0.5) : 0) + (x.no && y.no ? (x.no === y.no ? 2 : -2) : 0); };
  const n = a.length, m = b.length, S = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)), B = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1)); for (let i = 1; i <= n; i++) { S[i][0] = i * GAP; B[i][0] = 1; } for (let j = 1; j <= m; j++) { S[0][j] = j * GAP; B[0][j] = 2; }
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) { const d = S[i - 1][j - 1] + fit(a[i - 1], b[j - 1]), u = S[i - 1][j] + GAP, l = S[i][j - 1] + GAP; S[i][j] = Math.max(d, u, l); B[i][j] = d >= u && d >= l ? 0 : u >= l ? 1 : 2; }
  const out: [number, number][] = []; let i = n, j = m; while (i || j) { const k = i && j ? B[i][j] : i ? 1 : 2; if (k === 0) out.push([--i, --j]); else if (k === 1) out.push([--i, -1]); else out.push([-1, --j]); } return out.reverse(); }
export type Pairing = { bytes: Uint8Array; pairs: number; left: number; right: number; differ: number };
// One document with the first on the left and the second on the right. Without a second one the right side is empty, to write in.
export async function sideBySide(first_: Uint8Array, second: Uint8Array | null): Promise<Pairing> {
  const p = await load(first_), q = second ? await load(second) : null, a = bits(p), b = q ? bits(q) : []; if (a.length > 3000 || b.length > 3000) throw new Error("These documents are too long for this (3,000 paragraphs at most)."); const d = p.doc, el = (n: string, at: Record<string, string> = {}, ...c: (Element | null)[]) => { const e = d.createElementNS(W, `w:${n}`); for (const k in at) e.setAttributeNS(W, `w:${k}`, at[k]); c.forEach(x => x && e.appendChild(x)); return e; };
  const rows = second ? pair(a, b) : a.map((_, i) => [i, -1] as [number, number]), sect = kids(body(p), "sectPr").pop() || null, size = (n: string, k: string, or: number) => Number(first(sect, n)?.getAttributeNS(W, k)) || or, wide = size("pgSz", "w", 11906) - size("pgMar", "left", 1440) - size("pgMar", "right", 1440), half = Math.max(1500, Math.floor(wide / 2));
  // From the second file: the words with their own letters (bold, colour, a Lao font). Its styles and pictures aren't in this file.
  const plain = (src: Element, like: Element | null): Element => { const e = el("p"), lp = like && like.localName === "p" ? first(like, "pPr") : null; if (lp) { const c = lp.cloneNode(true) as Element; kids(c, "numPr").concat(kids(c, "sectPr")).forEach(x => x.remove()); e.appendChild(c); }
    const go = (n: Element) => { for (const r of Array.from(n.children)) { if (r.namespaceURI !== W || /^(del|moveFrom|pPr)$/.test(r.localName)) continue; if (r.localName !== "r") { go(r); continue; } const x = el("r"), rp = first(r, "rPr"); if (rp) { const y = el("rPr"); for (const c of kids(rp)) if (/^(rFonts|b|bCs|i|iCs|caps|smallCaps|strike|color|sz|szCs|highlight|u|vertAlign|rtl|cs|lang)$/.test(c.localName)) y.appendChild(d.importNode(c, true)); if (y.children.length) x.appendChild(y); }
        for (const c of kids(r)) if (/^(t|tab|br|cr|noBreakHyphen|sym)$/.test(c.localName) && c.getAttributeNS(W, "type") !== "page") x.appendChild(d.importNode(c, true)); if (Array.from(x.children).some(c => c.localName !== "rPr")) e.appendChild(x); } }; go(src); return e; };
  const other = (x: Bit, like: Bit | null): Element[] => { if (x.el.localName === "p") return [plain(x.el, like && like.el)]; const t = d.importNode(x.el, true) as Element; for (const c of Array.from(t.getElementsByTagNameNS(W, "p"))) c.replaceWith(plain(c, null)); Array.from(t.getElementsByTagNameNS(W, "tblStyle")).forEach(s => s.remove()); return [t, el("p")]; };
  const cell = (l: Element[], shade = "") => el("tc", {}, el("tcPr", {}, el("tcW", { w: String(half), type: "dxa" }), shade ? el("shd", { val: "clear", color: "auto", fill: shade }) : null), ...(l.length ? l : [el("p")]));
  const line = (n: string) => el(n, { val: "single", sz: "4", space: "0", color: "BFC7D5" }), tbl = el("tbl", {}, el("tblPr", {}, el("tblW", { w: String(half * 2), type: "dxa" }), el("tblBorders", {}, ...["top", "left", "bottom", "right", "insideH", "insideV"].map(line)), el("tblLayout", { type: "fixed" }), el("tblCellMar", {}, el("left", { w: "100", type: "dxa" }), el("right", { w: "100", type: "dxa" }))), el("tblGrid", {}, el("gridCol", { w: String(half) }), el("gridCol", { w: String(half) })));
  let pairs = 0, left = 0, right = 0, differ = 0; const AMBER = "FDECC8", ROSE = "FBD5D5";
  for (const [i, j] of rows) { const x = i < 0 ? null : a[i], y = j < 0 ? null : b[j]; let c1 = "", c2 = ""; if (x && y) { pairs++; if (x.nums !== y.nums) { differ++; c1 = c2 = ROSE; } } else if (second) { if (x) { left++; c2 = AMBER; } else { right++; c1 = AMBER; } }
    const l = x ? [x.el, ...(x.el.localName === "tbl" ? [el("p")] : [])] : []; if (x && x.el.localName === "p") kids(first(x.el, "pPr") || x.el, "sectPr").forEach(s => s.remove()); tbl.appendChild(el("tr", {}, el("trPr", {}, el("cantSplit")), cell(l, c1), cell(y ? other(y, x) : [], c2))); }
  const home = body(p); for (const e of kids(home)) if (e !== sect) e.remove(); home.insertBefore(tbl, sect); home.insertBefore(el("p"), sect); return { bytes: await save(p), pairs, left, right, differ }; }
// Rows of a side-by-side document whose numbers don't agree, or with one side empty.
export function sidesOf(tables: string[][][]) { const out: { row: number; why: string; text: string }[] = []; for (const t of tables) if (t.length > 1 && t.every(r => r.length === 2)) t.forEach((r, i) => { const [a, b] = r.map(s => s.trim()); if (!a && !b) return; if (!a || !b) out.push({ row: i + 1, why: a ? "Nothing on the right" : "Nothing on the left", text: a || b }); else if (numbers(a) !== numbers(b)) out.push({ row: i + 1, why: `Numbers differ: ${numbers(a) || "none"} · ${numbers(b) || "none"}`, text: a }); }); return out; }
