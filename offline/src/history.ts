// Quill Tools › Paragraph History: the same paragraph in each kept save of the document, and what changed in it.
export type Snap = { at: number; paras: string[] };
const bits = (s: string) => s.toLowerCase().match(/[\p{L}\p{M}]+|\d+/gu) || [];
export function alike(a: string, b: string): number { if (a === b) return 1; const x = bits(a), y = bits(b); if (!x.length || !y.length) return 0;
  // Lao and Thai have no spaces between words: pairs of letters are compared there.
  const two = (l: string[]) => { const t = l.join(" "), o = new Map<string, number>(); for (let i = 0; i < t.length - 1; i++) { const k = t.slice(i, i + 2); o.set(k, (o.get(k) || 0) + 1); } return o; }, p = two(x), q = two(y); let n = 0, m = 0; for (const v of p.values()) m += v; for (const [k, v] of q) { m += v; n += 2 * Math.min(v, p.get(k) || 0); } return m ? n / m : 0; }
function match(text: string, at: number, l: string[]): number { let best = -1, score = 0; const far = (i: number) => Math.abs(i - at) / Math.max(l.length, 10);
  for (let i = 0; i < l.length; i++) if (l[i] === text && (best < 0 || far(i) < far(best))) best = i; if (best >= 0) return best;
  for (let i = 0; i < l.length; i++) { if (!l[i].trim()) continue; const s = alike(text, l[i]) - far(i) * 0.2; if (s > score) { score = s; best = i; } } return score >= 0.45 ? best : -1; }
// The paragraph's earlier texts, newest first, each with when it was last so. now: the document's paragraphs as they are.
export function historyOf(now: string[], at: number, snaps: Snap[]): { at: number; text: string; first: boolean }[] {
  const out: { at: number; text: string; first: boolean }[] = []; let text = now[at] || "", i = at; if (!text.trim()) return out;
  const l = [...snaps].sort((a, b) => b.at - a.at); for (let k = 0; k < l.length; k++) { const j = match(text, i, l[k].paras); if (j < 0) break; if (l[k].paras[j] !== text) { text = l[k].paras[j]; out.push({ at: l[k].at, text, first: false }); } i = j; if (k === l.length - 1 && out.length) out[out.length - 1].first = true; }
  return out; }
// What changed from a to b, word by word: ["=", same], ["-", taken out], ["+", put in].
export function diff(a: string, b: string): [string, string][] { const cut = (s: string) => s.match(/\d[\d.,]*\d|[\p{L}\p{M}\d]+|\s+|[^\p{L}\p{M}\d\s]/gu) || [], x = cut(a).slice(0, 1500), y = cut(b).slice(0, 1500), L = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: [string, string][] = [], put = (k: string, s: string) => { const z = out[out.length - 1]; if (z && z[0] === k) z[1] += s; else out.push([k, s]); }; let i = 0, j = 0;
  while (i < x.length || j < y.length) { if (i < x.length && j < y.length && x[i] === y[j]) { put("=", x[i]); i++; j++; } else if (i < x.length && (j >= y.length || L[i + 1][j] >= L[i][j + 1])) put("-", x[i++]); else put("+", y[j++]); }
  return out; }
