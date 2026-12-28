// Reads a spreadsheet formula into its parts, so it can be told in words (why.ts) and moved when rows are added (draft.ts).
// Only the reading is here: every value is still worked out by Sumbook itself.
export type Ref = { sheet: string; r1: number; c1: number; r2: number; c2: number };   // from 0; "" is the formula's own sheet
type At = { s: number; e: number };                                                    // where it is in the formula's text
export type Node = At & ({ t: "num"; v: number } | { t: "str"; v: string } | { t: "bool"; v: boolean } | { t: "err"; v: string } | { t: "ref"; ref: Ref; one: boolean } | { t: "name"; v: string } | { t: "fn"; f: string; a: Node[] } | { t: "bin"; op: string; l: Node; r: Node } | { t: "neg"; x: Node } | { t: "pct"; x: Node } | { t: "none" });
type Tok = At & { k: "num" | "str" | "err" | "ref" | "name" | "fn" | "op"; v: string };
export const ROWS = 1048576, COLS = 16384;
export const colName = (c: number) => { let s = ""; for (c++; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + (c - 1) % 26) + s; return s; };
export const colNo = (s: string) => [...s.toUpperCase()].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1;
export const a1 = (r: number, c: number) => colName(c) + (r + 1);
export const quote = (n: string) => /^[A-Za-z_\u0080-\uffff][\w.\u0080-\uffff]*$/.test(n) && !/^([A-Za-z]{1,3}\d+|[RrCc]\d*|TRUE|FALSE)$/i.test(n) ? n : `'${n.replace(/'/g, "''")}'`;
export const refText = (x: Ref, own = "") => `${x.sheet && x.sheet !== own ? quote(x.sheet) + "!" : ""}${x.r2 === ROWS - 1 && x.r1 === 0 ? `${colName(x.c1)}:${colName(x.c2)}` : x.c2 === COLS - 1 && x.c1 === 0 ? `${x.r1 + 1}:${x.r2 + 1}` : a1(x.r1, x.c1) + (x.r1 === x.r2 && x.c1 === x.c2 ? "" : ":" + a1(x.r2, x.c2))}`;

const SHEET = String.raw`(?:'(?:[^']|'')+'|[A-Za-z_\u0080-\uffff][\w.\u0080-\uffff]*)!`, CELL = String.raw`\$?[A-Za-z]{1,3}\$?[1-9]\d{0,6}`, END = String.raw`(?![\w.(\u0080-\uffff])`;
const REF = new RegExp(`(${SHEET})?(?:(${CELL}):(${CELL})|(\\$?[A-Za-z]{1,3}):(\\$?[A-Za-z]{1,3})|(\\$?[1-9]\\d{0,6}):(\\$?[1-9]\\d{0,6})|(${CELL}))${END}`, "y");
const NUM = /(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y, STR = /"(?:[^"]|"")*"/y, ERR = /#(?:N\/A|[A-Z0-9]+[!?/]?[A-Z0-9]*[!?]?)/y, NAME = /[A-Za-z_\\\u0080-\uffff][\w.\\\u0080-\uffff]*/y, OP = /<>|<=|>=|[-+*/^&=<>%(),;]/y;
const cell = (s: string) => { const m = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(s)!; return { c: colNo(m[1]), r: Number(m[2]) - 1 }; };
export function tokens(src: string): Tok[] { const out: Tok[] = []; let i = src[0] === "=" ? 1 : 0; const at = (re: RegExp) => { re.lastIndex = i; return re.exec(src); };
  while (i < src.length) { if (/\s/.test(src[i])) { i++; continue; } let m: RegExpExecArray | null, k: Tok["k"];
    if ((m = at(STR))) k = "str"; else if ((m = at(REF))) k = "ref"; else if ((m = at(ERR))) k = "err"; else if ((m = at(NUM))) k = "num"; else if ((m = at(NAME))) { k = "name"; if (src[i + m[0].length] === "(") k = "fn"; } else if ((m = at(OP))) k = "op"; else throw new Error("unread");
    out.push({ k, v: m[0], s: i, e: i + m[0].length }); i += m[0].length; if (k === "ref" && /[:#[]/.test(src[i] || "")) throw new Error("unread"); if (k === "name" && /[![#:]/.test(src[i] || "")) throw new Error("unread"); }
  return out; }
export function toRef(text: string): Ref | null { REF.lastIndex = 0; const s = text.trim(), m = REF.exec(s); if (!m || m[0].length !== s.length) return null; const sheet = m[1] ? m[1].slice(0, -1).replace(/^'|'$/g, "").replace(/''/g, "'") : "";
  let r1: number, c1: number, r2: number, c2: number; const n = (x: string) => x.replace("$", "");
  if (m[2]) { const a = cell(m[2]), b = cell(m[3]); r1 = a.r; c1 = a.c; r2 = b.r; c2 = b.c; } else if (m[4]) { r1 = 0; r2 = ROWS - 1; c1 = colNo(n(m[4])); c2 = colNo(n(m[5])); } else if (m[6]) { c1 = 0; c2 = COLS - 1; r1 = Number(n(m[6])) - 1; r2 = Number(n(m[7])) - 1; } else { const a = cell(m[8]); r1 = r2 = a.r; c1 = c2 = a.c; }
  if (Math.max(r1, r2) >= ROWS || Math.max(c1, c2) >= COLS) return null; return { sheet, r1: Math.min(r1, r2), c1: Math.min(c1, c2), r2: Math.max(r1, r2), c2: Math.max(c1, c2) }; }

const LEVELS = [["=", "<>", "<", ">", "<=", ">="], ["&"], ["+", "-"], ["*", "/"], ["^"]];
// null: a formula this can't read (tables, spills, arrays); it is then told as one piece.
export function parse(src: string): Node | null { let T: Tok[]; try { T = tokens(src); } catch (e) { return null; } let p = 0;
  const is = (v: string) => T[p] && T[p].k === "op" && T[p].v === v;
  const level = (n: number): Node => { if (n === LEVELS.length) return unary(); let l = level(n + 1); while (T[p] && T[p].k === "op" && LEVELS[n].includes(T[p].v)) { const op = T[p++].v, r = level(n + 1); l = { t: "bin", op, l, r, s: l.s, e: r.e }; } return l; };
  const unary = (): Node => { if (is("-") || is("+")) { const o = T[p++], x = unary(); return o.v === "+" ? { ...x, s: o.s } : { t: "neg", x, s: o.s, e: x.e }; } let x = atom(); while (is("%")) { x = { t: "pct", x, s: x.s, e: T[p].e }; p++; } return x; };
  const atom = (): Node => { const o = T[p++]; if (!o) throw new Error("unread"); const at = { s: o.s, e: o.e };
    if (o.k === "num") return { t: "num", v: Number(o.v), ...at }; if (o.k === "str") return { t: "str", v: o.v.slice(1, -1).replace(/""/g, '"'), ...at }; if (o.k === "err") return { t: "err", v: o.v, ...at };
    if (o.k === "ref") { const ref = toRef(o.v); if (!ref) throw new Error("unread"); return { t: "ref", ref, one: ref.r1 === ref.r2 && ref.c1 === ref.c2, ...at }; }
    if (o.k === "name") return /^(true|false)$/i.test(o.v) ? { t: "bool", v: /^t/i.test(o.v), ...at } : { t: "name", v: o.v, ...at };
    if (o.k === "fn") { p++; const a: Node[] = []; if (!is(")")) for (;;) { if (is(",") || is(";") || is(")")) a.push({ t: "none", s: T[p].s, e: T[p].s }); else a.push(level(0)); if (is(",") || is(";")) { p++; continue; } break; } if (!is(")")) throw new Error("unread"); return { t: "fn", f: o.v.toUpperCase().replace(/^_XLFN\.(_XLWS\.)?/, ""), a, s: o.s, e: T[p++].e }; }
    if (o.v === "(") { const x = level(0); if (!is(")")) throw new Error("unread"); return { ...x, s: o.s, e: T[p++].e }; } throw new Error("unread"); };
  try { const n = level(0); return p === T.length ? n : null; } catch (e) { return null; } }

// A piece of a formula as a formula of its own that means the same on any sheet: refs without a sheet are given theirs.
export function piece(src: string, sheet: string, at: At = { s: src[0] === "=" ? 1 : 0, e: src.length }) { let out = "", i = at.s; for (const t of tokens(src)) { if (t.s < at.s || t.e > at.e) continue; out += src.slice(i, t.s) + (t.k === "ref" && !t.v.includes("!") ? quote(sheet) + "!" : "") + t.v; i = t.e; } return "=" + out + src.slice(i, at.e); }
export const refsIn = (n: Node | null, out: Ref[] = []): Ref[] => { if (!n) return out; if (n.t === "ref") out.push(n.ref); else if (n.t === "fn") n.a.forEach(x => refsIn(x, out)); else if (n.t === "bin") { refsIn(n.l, out); refsIn(n.r, out); } else if (n.t === "neg" || n.t === "pct") refsIn(n.x, out); return out; };

// The formula after n rows are added before row `at` of a sheet, or after -n rows from `at` are taken out, as Sumbook itself changes it.
export function moved(src: string, own: string, sheet: string, at: number, n: number): string { let T: Tok[]; try { T = tokens(src); } catch (e) { return src; } let out = "", i = 0;
  for (const t of T) { if (t.k !== "ref") continue; const bang = t.v.lastIndexOf("!"), on = bang < 0 ? own : t.v.slice(0, bang).replace(/^'|'$/g, "").replace(/''/g, "'"); if (on.toLowerCase() !== sheet.toLowerCase()) continue; const body = t.v.slice(bang + 1), ps = body.split(":"); if (!ps.every(x => /\d/.test(x))) continue;
    const row = (x: string) => Number(/(\d+)$/.exec(x)![1]) - 1; let lo = row(ps[0]), hi = row(ps[ps.length - 1]), gone = false;
    if (n > 0) { if (lo >= at) lo += n; if (hi >= at) hi += n; } else { const end = at - n; if (lo >= at && hi < end) gone = true; else { lo = lo >= end ? lo + n : lo >= at ? at : lo; hi = hi >= end ? hi + n : hi >= at ? at - 1 : hi; } }
    const put = (x: string, r: number) => x.replace(/\d+$/, String(r + 1)); out += src.slice(i, t.s) + (gone ? "#REF!" : t.v.slice(0, bang + 1) + (ps.length === 1 ? put(ps[0], lo) : `${put(ps[0], lo)}:${put(ps[1], hi)}`)); i = t.e; }
  return out + src.slice(i); }
