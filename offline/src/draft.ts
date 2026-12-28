// A draft of a workbook, compared with the workbook it came from. Three copies are looked at: how it was when the draft was made
// (base), how it is now (mine), and the draft (theirs), so what changed on each side is known. Only what is typed in the cells is
// compared. Rows added or taken out are found first, so one new row isn't shown as a hundred changes.
import { moved } from "./formula.ts";
export type Grid = { name: string; rows: any[][] };                          // what is typed in each cell, from A1; null: empty
export type Op = { at: number; n: number };                                  // n rows added before row `at`, or -n taken out from it
export type Change = { sheet: string; r: number; c: number; was: any; now: any; mine: any; clash: boolean };   // r: the row in the draft
export type SheetDiff = { name: string; ops: Op[]; cells: Change[]; problem: string; isNew: boolean };
export type BookDiff = { sheets: SheetDiff[]; gone: string[] };
const blank = (v: any) => v === null || v === undefined || v === "";
export const same = (a: any, b: any) => blank(a) && blank(b) || a === b || typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= Math.abs(b) * 1e-12 || !!a && !!b && typeof a === "object" && JSON.stringify(a) === JSON.stringify(b);
const trim = (rows: any[][]) => { const l = rows.map(r => { let n = r.length; while (n && blank(r[n - 1])) n--; return r.slice(0, n); }); let n = l.length; while (n && !l[n - 1].length) n--; return l.slice(0, n); };
// The same row, wherever it now is: the row numbers in its formulas don't count.
const key = (r: any[]) => JSON.stringify(r.map(v => blank(v) ? "" : typeof v === "string" && v[0] === "=" ? v.replace(/(\$?[A-Za-z]{1,3}\$?)\d+/g, "$1#") : v));

export function align(a0: any[][], b0: any[][]): Op[] { const a = trim(a0), b = trim(b0), A = a.map(key), B = b.map(key); let p = 0; while (p < A.length && p < B.length && A[p] === B[p]) p++; let q = 0; while (q < A.length - p && q < B.length - p && A[A.length - 1 - q] === B[B.length - 1 - q]) q++;
  const n = A.length - p - q, m = B.length - p - q; if (!n && !m || n * m > 4e6) return [];
  // Matching two rows costs how much of them differs; adding or taking one out costs a little more than half.
  const cost = (i: number, j: number) => { if (A[p + i] === B[p + j]) return 0; const x = a[p + i], y = b[p + j], w = Math.max(x.length, y.length); if (!w) return 0; if (!x.length || !y.length) return 1; let d = 0; for (let c = 0; c < w; c++) if (key([x[c]]) !== key([y[c]])) d++; return d / w; };
  const W = m + 1, D = new Float64Array((n + 1) * W), GAP = .55; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { if (!i && !j) continue; let v = Infinity; if (i && j) v = D[(i - 1) * W + j - 1] + cost(i - 1, j - 1); if (i) v = Math.min(v, D[(i - 1) * W + j] + GAP); if (j) v = Math.min(v, D[i * W + j - 1] + GAP); D[i * W + j] = v; }
  const steps: string[] = []; let i = n, j = m; while (i || j) { const v = D[i * W + j]; if (i && j && Math.abs(v - D[(i - 1) * W + j - 1] - cost(i - 1, j - 1)) < 1e-9) { steps.push("="); i--; j--; } else if (i && Math.abs(v - D[(i - 1) * W + j] - GAP) < 1e-9) { steps.push("-"); i--; } else { steps.push("+"); j--; } } steps.reverse();
  // Rows after the last one of the old sheet aren't "added": they are only filled in.
  const ops: Op[] = []; let at = p, left = n; for (const s of steps) { const o = ops[ops.length - 1]; if (s === "=") { at++; left--; } else if (s === "+") { if (left || q) { if (o && o.n > 0 && o.at + o.n === at) o.n++; else ops.push({ at, n: 1 }); } at++; } else { left--; if (o && o.n < 0 && o.at === at) o.n--; else ops.push({ at, n: -1 }); } }
  return ops; }
const sameOps = (a: Op[], b: Op[]) => JSON.stringify(a) === JSON.stringify(b);
export const applyOps = (book: Grid[], sheet: string, ops: Op[]): Grid[] => ops.reduce((bk, o) => bk.map(g => { let rows = g.rows; if (g.name === sheet) { rows = rows.slice(); while (rows.length < o.at) rows.push([]); if (o.n > 0) rows.splice(o.at, 0, ...Array.from({ length: o.n }, () => [])); else rows.splice(o.at, -o.n); } return { name: g.name, rows: rows.map(r => r.some(v => typeof v === "string" && v[0] === "=") ? r.map(v => typeof v === "string" && v[0] === "=" ? moved(v, g.name, sheet, o.at, o.n) : v) : r) }; }), book);

export function diffBook(base0: Grid[] | null, mine0: Grid[], theirs: Grid[]): BookDiff { let base = base0 || mine0, mine = mine0, th = theirs; const find = (b: Grid[], n: string) => b.find(g => g.name.toLowerCase() === n.toLowerCase()), out = new Map<string, SheetDiff>();
  for (const t of theirs) { const b = find(base, t.name), m = find(mine, t.name), d: SheetDiff = { name: t.name, ops: [], cells: [], problem: "", isNew: !m }; out.set(t.name, d); if (!m) { if (b && base0) d.problem = "This sheet isn't in your workbook any more, so its changes can't be brought in."; continue; } if (!b) continue;
    const to = align(find(base0 || mine0, t.name)!.rows, t.rows), mo = base0 ? align(b.rows, m.rows) : [];
    if (sameOps(to, mo)) base = applyOps(base, t.name, to); else if (!mo.length) { d.ops = to; base = applyOps(base, t.name, to); mine = applyOps(mine, t.name, to); } else if (!to.length) { base = applyOps(base, t.name, mo); th = applyOps(th, t.name, mo); } else d.problem = "Rows were added or taken out here in both your workbook and the draft, so they can't be matched safely. Compare this sheet by eye."; }
  for (const t of th) { const d = out.get(t.name)!; if (d.problem) continue; const b = find(base, t.name), m = find(mine, t.name), h = Math.max(t.rows.length, b ? b.rows.length : 0, m ? m.rows.length : 0); for (let r = 0; r < h; r++) { const x = t.rows[r] || [], y = (b && b.rows[r]) || [], z = (m && m.rows[r]) || []; for (let c = 0; c < Math.max(x.length, y.length, z.length); c++) { if (same(x[c], y[c]) || same(x[c], z[c])) continue; d.cells.push({ sheet: t.name, r, c, was: y[c] ?? null, now: x[c] ?? null, mine: z[c] ?? null, clash: !!b && !same(y[c], z[c]) }); } } }
  return { sheets: [...out.values()].filter(d => d.cells.length || d.ops.length || d.problem || d.isNew), gone: (base0 || []).filter(g => !find(theirs, g.name) && find(mine0, g.name)).map(g => g.name) }; }

// The mark a draft carries in its own file (among its keywords), so it is known again when it is opened another day.
const MARK = /sumbook-draft-([a-z0-9]{8,20})/;
export const markOf = (core: string) => (MARK.exec(core) || ["", ""])[1];
export const withMark = (core: string, id: string) => { const m = `sumbook-draft-${id}`; if (MARK.test(core)) return core.replace(MARK, m); if (/<cp:keywords\s*\/>/.test(core)) return core.replace(/<cp:keywords\s*\/>/, `<cp:keywords>${m}</cp:keywords>`); if (/<cp:keywords>/.test(core)) return core.replace(/<cp:keywords>([^<]*)/, (_, k) => `<cp:keywords>${k.trim() ? k + " " : ""}${m}`); return core.replace(/<\/(cp:)?coreProperties>/, (e) => `<cp:keywords>${m}</cp:keywords>${e}`); };
