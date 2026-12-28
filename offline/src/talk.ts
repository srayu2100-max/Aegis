// How long a talk takes: worked out from the speaker notes, then from real rehearsals, which are always believed first.
import { norm, type Slide } from "./deck.ts";
export type Run = { at: string; slides: { title: string; s: number; words: number }[] };
const seg: any = typeof (Intl as any).Segmenter === "function" ? new (Intl as any).Segmenter("en", { granularity: "word" }) : null;
// Lao, Thai, Khmer and Chinese are written without spaces, so words are counted the way the language breaks them.
export const words = (t: string): number => { if (!seg) return t.split(/\s+/).filter(Boolean).length; let n = 0; for (const x of seg.segment(t)) if (x.isWordLike) n++; return n; };
export const PACE = 130, clock = (s: number) => { const n = Math.max(0, Math.round(s)), h = Math.floor(n / 3600), m = Math.floor(n / 60) % 60; return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(n % 60).padStart(2, "0")}`; };
// A slide clicked past, faster than anybody speaks, tells nothing.
const spoken = (x: { s: number; words: number }) => x.s >= 2 && (x.words < 15 || x.words / x.s * 60 <= 330);
// Words a minute, from what was really said: only slides with notes, and only when there is enough to go on.
export const paceOf = (runs: Run[]) => { let w = 0, s = 0; for (const r of runs.slice(-5)) for (const x of r.slides) if (x.words >= 15 && x.s >= 5 && spoken(x)) { w += x.words; s += x.s; } return s >= 60 ? Math.min(230, Math.max(60, Math.round(w / s * 60))) : 0; };
export type Line = { index: number; title: string; s: number; how: "rehearsed" | "notes" | "guess"; words: number; from: number; plan: number; by: number };
export function planOf(slides: Slide[], runs: Run[], minutes: number, pace: number): { lines: Line[]; total: number; want: number } { const used = slides.filter(s => !s.hidden), lines: Line[] = used.map((s, i) => { const w = words(s.notes.join("\n")), key = norm(s.title).toLowerCase(), was = runs.slice(-3).flatMap(r => { const same = r.slides.filter(x => norm(x.title).toLowerCase() === key), x = r.slides[i] && norm(r.slides[i].title).toLowerCase() === key ? r.slides[i] : same.length === 1 ? same[0] : null;
      // Notes that have changed a lot since then make an old rehearsal of the slide useless.
      return x && spoken(x) && Math.abs(x.words - w) <= Math.max(10, x.words * .25) ? [x.s] : []; }); const shown = words(s.texts.filter(t => !t.foot).flatMap(t => t.paras.map(p => p.text)).join("\n"));
    return { index: s.index, title: s.title, words: w, how: was.length ? "rehearsed" : w >= 5 ? "notes" : "guess", s: was.length ? was.reduce((a, b) => a + b, 0) / was.length : w >= 5 ? w / pace * 60 + 3 : Math.max(20, Math.min(120, 15 + shown / pace * 60)), from: 0, plan: 0, by: 0 }; });
  const total = lines.reduce((n, l) => n + l.s, 0), want = minutes * 60; let a = 0, b = 0; for (const l of lines) { l.from = a; a += l.s; l.plan = total && want ? l.s * want / total : l.s; b += l.plan; l.by = b; } return { lines, total, want }; }
export function advice(p: { lines: Line[]; total: number; want: number }, pace: number): string[] { const over = p.total - p.want, out: string[] = []; if (!p.want || !p.lines.length) return out; if (Math.abs(over) <= Math.max(20, p.want * .05)) return ["It fits."];
  if (over < 0) return [`About ${clock(-over)} is left: time for questions, or for going slower.`]; const long = [...p.lines].sort((x, y) => y.s - x.s), avg = p.total / p.lines.length; out.push(`It is about ${clock(over)} too long: roughly ${Math.round(over / 60 * pace / 10) * 10 || 10} spoken words to take out.`);
  const top = long.filter(l => l.s > avg * 1.3).slice(0, 3); if (top.length) out.push(`Start with the longest: ${top.map(l => `slide ${l.index + 1} (${clock(l.s)})`).join(", ")}.`); let n = 0, k = 0; for (const l of [...long].sort((x, y) => x.s - y.s)) { if (n >= over) break; n += l.s; k++; } if (over > p.want) out.push("This is more than twice the time. Think about a shorter version for this talk."); return out; }
// Where a speaker is against the plan. behind: seconds, less than nothing when ahead.
export const behind = (lines: Line[], at: number, spent: number, here: number) => { const l = lines[at]; if (!l) return 0; const start = l.by - l.plan, before = spent - here; return here <= l.plan ? before - start : spent - l.by; };
