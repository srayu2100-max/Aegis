// Quill Tools › Check Details: things in a document that don't agree with each other. It only looks at the document itself, on this
// computer, and says "check this", never "this is wrong": the person decides.
import { fromWords } from "./words.ts";
export type Para = { text: string; table?: string[][] };
export type Finding = { kind: string; title: string; why: string; find: string[]; fix?: { from: string; to: string } };
const MON = "january february march april may june july august september october november december".split(" "), DAY = "sunday monday tuesday wednesday thursday friday saturday".split(" ");
const NUM = "\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?", CUR = "US\\$|USD|LAK|THB|EUR|GBP|CNY|VND|SGD|JPY|\\$|€|£|¥|₭|฿|₫", num = (s: string) => Number(s.replace(/,/g, ""));
const same = (a: number, b: number) => Math.abs(a - b) < 0.005, cut = (s: string, n = 90) => s.length > n ? `${s.slice(0, n - 1)}…` : s;
const CODE: Record<string, string> = { "US$": "USD", "$": "USD", "€": "EUR", "£": "GBP", "¥": "CNY", "₭": "LAK", "฿": "THB", "₫": "VND" }, cur = (c: string) => CODE[c.toUpperCase()] || c.toUpperCase();
export function near(a: string, b: string, max = 2): number { if (Math.abs(a.length - b.length) > max) return 99; let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; }

// Every date in a text, with where it is. dmy: 03/04/2026 read as 3 April (the way of Laos, Thailand and the UK).
type D = { at: number; end: number; text: string; y: number; m: number; d: number; ok: boolean; slash: boolean; day: number };
export function dates(t: string): D[] { const out: D[] = [], M = MON.map(m => m.length > 3 ? `${m.slice(0, 3)}(?:${m.slice(3)})?` : m).join("|"), W = DAY.map(d => `${d.slice(0, 3)}(?:${d.slice(3)})?`).join("|");
  const add = (x: RegExpMatchArray, y: string, m: number, d: string, slash: boolean, w = "") => { const Y = Number(y), D2 = Number(d), dt = new Date(Date.UTC(Y, m - 1, D2)); const at = x.index || 0; if (out.some(o => at < o.end && at + x[0].length > o.at)) return;
    out.push({ at, end: at + x[0].length, text: x[0].trim(), y: Y, m, d: D2, slash, ok: m >= 1 && m <= 12 && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === D2, day: w ? DAY.findIndex(q => q.startsWith(w.toLowerCase().slice(0, 3))) : -1 }); }, mo = (s: string) => MON.findIndex(q => q.startsWith(s.toLowerCase().slice(0, 3))) + 1;
  for (const x of t.matchAll(new RegExp(`\\b(?:(${W})\\.?,?\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${M})\\.?,?\\s+(\\d{4})\\b`, "gi"))) add(x, x[4], mo(x[3]), x[2], false, x[1]);
  for (const x of t.matchAll(new RegExp(`\\b(?:(${W})\\.?,?\\s+)?(${M})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, "gi"))) add(x, x[4], mo(x[2]), x[3], false, x[1]);
  for (const x of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) add(x, x[1], Number(x[2]), x[3], false);
  for (const x of t.matchAll(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/g)) { const us = Number(x[2]) > 12 && Number(x[1]) <= 12; add(x, x[3], Number(us ? x[1] : x[2]), us ? x[2] : x[1], true); }
  return out.sort((a, b) => a.at - b.at); }

export function check(doc: Para[]): Finding[] {
  const out: Finding[] = [], lines: string[] = []; for (const p of doc) { if (p.table) for (const r of p.table) lines.push(r.map(c => c.replace(/\s+/g, " ").trim()).join(" \t ")); else lines.push(p.text); }
  const all = lines.join("\n");

  // Left to fill in.
  for (const l of lines) { for (const x of l.matchAll(/\{\{[^{}]{1,120}\}\}|\[(?:insert|your|name|date|amount|address|company|client|to be|tbc|tbd)[^\]]{0,60}\]|\bTB[CD]\b|\bX{3,}\b|_{5,}|\blorem ipsum\b/gi)) out.push({ kind: "Left to fill in", title: cut(x[0]), why: cut(l.trim()), find: [x[0]] });
    for (const x of l.matchAll(/\b([A-Za-z]{2,})\s+\1\b/g)) if (!/^(had|that|bora|pago|ha|bye|no|very)$/i.test(x[1]) && x[0].split(/\s+/)[0] === x[0].split(/\s+/)[1]) out.push({ kind: "Word written twice", title: x[0], why: cut(l.trim()), find: [x[0]], fix: { from: x[0], to: x[1] } }); }

  // A number in words beside the same number in figures: "thirty (60) days", "USD 1,250 (one thousand two hundred US dollars)".
  for (const l of lines) {
    for (const x of l.matchAll(new RegExp(`((?:[A-Za-z][A-Za-z-]*[\\s,]+){1,14})\\(\\s*(?:${CUR})?\\s*(${NUM})\\s*(?:%|[A-Za-z]{2,12})?\\s*\\)`, "gi"))) { const w = fromWords(x[1].replace(/\b(?:US|Lao|Thai)?\s*(?:dollars?|kip|baht|euros?|pounds?|percent|per cent|only)\s*$/i, "")); if (w && !same(w.value, num(x[2]))) out.push({ kind: "Words and figures", title: `“${w.words}” but (${x[2]})`, why: cut(l.trim()), find: [x[0].trim(), `(${x[2]})`] }); }
    for (const x of l.matchAll(new RegExp(`(?:${CUR})?\\s*(${NUM})\\s*(?:${CUR}|%|[A-Za-z]{2,8})?\\s*\\(([^()]{3,160})\\)`, "gi"))) { const t = x[2].replace(/\b(?:US|Lao|Thai|United States)?\s*(?:dollars?|kip|baht|euros?|pounds?|percent|per cent|days?|months?|years?|only|cents?|and \d+\/100)\b\.?/gi, " ").trim(), w = fromWords(t); if (w && w.words.split(" ").length >= t.replace(/-/g, " ").split(/[\s,]+/).filter(Boolean).length - 1 && !same(w.value, Math.floor(num(x[1]))) && !same(w.value, num(x[1]))) out.push({ kind: "Words and figures", title: `${x[1]} but “${w.words}”`, why: cut(l.trim()), find: [x[0].trim(), x[1]] }); }
  }

  // The same thing with two amounts: "Monthly fee: USD 500" in one place, "monthly fee of USD 550" in another.
  const amounts = new Map<string, { v: number; text: string; line: string }[]>();
  for (const l of lines) for (const x of l.matchAll(new RegExp(`((?:[A-Za-z][A-Za-z'-]*\\s+){0,5}[A-Za-z][A-Za-z'-]*)\\s*(?::|\\t|\\bis\\b|\\bof\\b|=)?\\s*(?:(${CUR})\\s?(${NUM})|(${NUM})\\s?(${CUR}|kip|baht|dollars))`, "gi"))) {
    const w = x[1].toLowerCase().replace(/'s\b/g, "").split(/\s+/).filter(q => !/^(the|a|an|of|is|are|be|will|shall|to|at|for|in|and|total|with|by|pay|pays|paid|this|that|agreed|sum|equal|equals)$/.test(q)).slice(-3), i = w.findIndex(q => /^(amount|fee|fees|price|deposit|rent|rental|salary|cost|budget|payment|value|balance|charge|rate|advance|penalty|discount|tax|vat|bonus)$/.test(q)); if (i < 0) continue;
    const key = `${w.slice(Math.max(0, i - 1), i + 1).join(" ").replace(/s$/, "")}|${cur((x[2] || x[5] || "").replace(/kip/i, "LAK").replace(/baht/i, "THB").replace(/dollars/i, "USD"))}`, v = num(x[3] || x[4]); if (key.split("|")[0].split(" ").length < 2) continue;
    if (!amounts.has(key)) amounts.set(key, []); amounts.get(key)!.push({ v, text: x[0], line: l }); }
  for (const [key, l] of amounts) { const vals = [...new Set(l.map(q => q.v))]; if (vals.length < 2 || vals.length > 4) continue; const a = l.find(q => q.v === vals[0])!, b = l.find(q => q.v === vals[1])!; if (a.line === b.line) continue;
    out.push({ kind: "Different amounts", title: `${key.split("|")[0]}: ${vals.map(q => q.toLocaleString("en-US")).join(" and ")} ${key.split("|")[1]}`, why: `${cut(a.line.trim(), 70)}  ·  ${cut(b.line.trim(), 70)}`, find: [b.text.trim(), a.text.trim()] }); }

  // Table totals.
  for (const p of doc) if (p.table && p.table.length > 2) { const t = p.table, last = t[t.length - 1]; if (!/\btotal\b|\bsum\b|ລວມ|รวม/i.test(last[0] || last.join(" ")) || /sub-?total|\bvat\b|\btax\b/i.test(t.map(r => r[0]).join(" "))) continue;
    for (let c = 1; c < last.length; c++) { const val = (s: string) => { const m = String(s || "").replace(new RegExp(CUR, "gi"), "").trim(); return new RegExp(`^(?:${NUM})$`).test(m) ? num(m) : null; }, tot = val(last[c]), body = t.slice(1, -1).map(r => val(r[c])); if (tot === null || body.length < 2 || body.some(b => b === null)) continue;
      const s = (body as number[]).reduce((a, b) => a + b, 0); if (!same(s, tot)) out.push({ kind: "Table total", title: `The total says ${last[c].trim()}, the rows add up to ${s.toLocaleString("en-US", { maximumFractionDigits: 2 })}`, why: `Column “${cut((t[0][c] || String(c + 1)).trim(), 40)}”`, find: [last[c].trim()] }); } }

  // Dates.
  let euro: D | null = null, usa: D | null = null;
  for (const l of lines) { const ds = dates(l); for (const d of ds) { if (!d.ok) { out.push({ kind: "Date", title: `${d.text} doesn't exist`, why: cut(l.trim()), find: [d.text] }); continue; }
      const w = new Date(Date.UTC(d.y, d.m - 1, d.d)).getUTCDay(); if (d.day >= 0 && d.day !== w) out.push({ kind: "Date", title: `${d.text} is a ${DAY[w][0].toUpperCase()}${DAY[w].slice(1)}`, why: cut(l.trim()), find: [d.text] });
      if (d.slash) { const [a, b] = d.text.split(/[/.]/).map(Number); if (a > 12) euro = euro || d; if (b > 12) usa = usa || d; } }
    for (let i = 1; i < ds.length; i++) { const a = ds[i - 1], b = ds[i], mid = l.slice(a.end, b.at); if (a.ok && b.ok && /^\s*(?:to|until|till|through|and ending on|and ends? on|–|—|-)\s*$/i.test(mid) && Date.UTC(b.y, b.m, b.d) < Date.UTC(a.y, a.m, a.d)) out.push({ kind: "Date", title: `Ends before it starts: ${a.text} to ${b.text}`, why: cut(l.trim()), find: [b.text] }); } }
  if (euro && usa) out.push({ kind: "Date", title: `Dates written two ways: ${(euro as D).text} and ${(usa as D).text}`, why: "One has the day first, the other the month first.", find: [(usa as D).text] });

  // Names, emails and phone numbers that are almost the same as another one.
  const count = (re: RegExp, keep = (_: string) => true) => { const m = new Map<string, number>(); for (const x of all.matchAll(re)) { const t = x[0].replace(/[.'’-]+$/, ""); if (keep(t)) m.set(t, (m.get(t) || 0) + 1); } return [...m]; };
  const pairs = (kind: string, l: [string, number][], close: (a: string, b: string) => boolean) => { const said = new Set<string>(); for (let i = 0; i < Math.min(l.length, 600); i++) for (let j = i + 1; j < Math.min(l.length, 600); j++) { let [a, b] = [l[i], l[j]]; if (!close(a[0], b[0])) continue; if (a[1] < b[1]) [a, b] = [b, a]; if (said.has(b[0])) continue; said.add(b[0]);
      out.push({ kind, title: `${b[0]} or ${a[0]}?`, why: `“${b[0]}” is there ${b[1] === 1 ? "once" : `${b[1]} times`}, “${a[0]}” ${a[1] === 1 ? "once" : `${a[1]} times`}.`, find: [b[0]], fix: { from: b[0], to: a[0] } }); } };
  pairs("Name", count(/(?<![\p{L}])\p{Lu}[\p{Ll}\p{M}'’.-]+(?:[ ]\p{Lu}[\p{L}\p{M}'’.-]+){1,3}(?![\p{L}])/gu, s => s.length >= 7), (a, b) => { const x = a.split(" "), y = b.split(" "); if (x.length !== y.length || a.replace(/[.’'-]/g, "") === b || /\d/.test(a + b)) return false; const diff = x.map((q, i) => [q, y[i]]).filter(([p, q]) => p !== q);
    return diff.length === 1 && diff[0][0].length > 2 && diff[0][1].length > 2 && `${diff[0][0]}s` !== diff[0][1] && `${diff[0][1]}s` !== diff[0][0] && near(diff[0][0].toLowerCase(), diff[0][1].toLowerCase()) <= (Math.min(diff[0][0].length, diff[0][1].length) > 5 ? 2 : 1) && diff[0][0][0] === diff[0][1][0]; });
  pairs("Email address", count(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g), (a, b) => a.toLowerCase() !== b.toLowerCase() && near(a.toLowerCase(), b.toLowerCase()) <= 2);
  pairs("Phone or account number", count(/(?<![\d,.])\+?\d[\d -]{7,18}\d(?![\d,.])/g, s => s.replace(/\D/g, "").length >= 8 && !dates(s).length), (a, b) => { const x = a.replace(/\D/g, ""), y = b.replace(/\D/g, ""); return x !== y && x.length === y.length && near(x, y, 1) === 1; });

  // Defined terms: (the “Supplier”).
  const terms = new Map<string, number>(); for (const x of all.matchAll(/\((?:[^()]{0,40}\s)?["“]([\p{Lu}][\p{L}\p{M}\d &'’-]{1,40})["”]\s*\)/gu)) terms.set(x[1], (terms.get(x[1]) || 0) + 1);
  for (const [t, n] of terms) { if (n > 1) out.push({ kind: "Defined term", title: `“${t}” is defined ${n} times`, why: "Two meanings for one word can cause a dispute.", find: [`“${t}”`, `"${t}"`, t] }); const uses = all.replace(/\{\{[^{}]*\}\}|\[\[[^[\]]*\]\]/g, " ").split(t).length - 1; if (uses <= n) out.push({ kind: "Defined term", title: `“${t}” is defined but never used`, why: "Use it, or take the definition out.", find: [`“${t}”`, `"${t}"`, t] }); }

  // "See clause 9" when the document has no clause 9 (only where the numbers are typed).
  const heads = new Set<string>(); for (const l of lines) { const m = l.match(/^\s*(?:(?:clause|section|article)\s+)?(\d{1,3}(?:\.\d{1,3}){0,3})[.):\s]\s*\S/i); if (m) heads.add(m[1].replace(/\.$/, "")); }
  if (heads.size >= 3) for (const l of lines) for (const x of l.matchAll(/\b(clause|section|article)s?\s+(\d{1,3}(?:\.\d{1,3}){0,3})\b(?!\s+(?:of|under)\s+the\s+(?:\w+\s+)?(?:law|act|code|decree))/gi)) if (!heads.has(x[2]) && !l.trim().startsWith(x[0])) out.push({ kind: "Reference", title: `There is no ${x[1].toLowerCase()} ${x[2]}`, why: cut(l.trim()), find: [x[0]] });

  const seen = new Set<string>(); return out.filter(f => { const k = `${f.kind}|${f.title}|${f.why}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 200);
}
