// Numbers in English words, both ways: 1250.5 → "one thousand two hundred fifty and 50/100", and back.
const ONE = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" "), TEN = "zero ten twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
const BIG: [string, number][] = [["trillion", 1e12], ["billion", 1e9], ["million", 1e6], ["thousand", 1e3]];
const under = (n: number): string => n < 20 ? ONE[n] : n < 100 ? TEN[Math.floor(n / 10)] + (n % 10 ? `-${ONE[n % 10]}` : "") : `${ONE[Math.floor(n / 100)]} hundred${n % 100 ? ` ${under(n % 100)}` : ""}`;
export function toWords(x: number): string { const v = Math.round(Math.abs(x) * 100), n = Math.floor(v / 100), c = v % 100; if (!isFinite(x) || n >= 1e15) return String(x);
  let r = n, out: string[] = []; for (const [w, b] of BIG) if (r >= b) { out.push(`${under(Math.floor(r / b))} ${w}`); r %= b; } if (r || !out.length) out.push(under(r));
  return `${x < 0 ? "minus " : ""}${out.join(" ")}${c ? ` and ${String(c).padStart(2, "0")}/100` : ""}`; }
const VAL: Record<string, number> = {}; ONE.forEach((w, i) => { VAL[w] = i; }); TEN.forEach((w, i) => { if (i > 1) VAL[w] = i * 10; }); VAL.fourty = 40; VAL.ninty = 90;
const MUL: Record<string, number> = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 };
export const isNumberWord = (w: string) => w in VAL || w in MUL;
// The number at the end of a run of words ("the sum of two hundred" → 200); null when the words don't end in one.
export function fromWords(text: string): { value: number; words: string } | null {
  const l = text.toLowerCase().replace(/-/g, " ").split(/[\s,]+/).filter(Boolean); let i = l.length; while (i > 0 && (isNumberWord(l[i - 1]) || (l[i - 1] === "and" && i < l.length && i > 1 && isNumberWord(l[i - 2])) || (l[i - 1] === "a" && i < l.length && l[i] in MUL))) i--;
  const w = l.slice(i); if (!w.length) return null; let all = 0, cur = 0;
  for (const x of w) { if (x === "and") continue; if (x === "a") cur = 1; else if (x in VAL) cur += VAL[x]; else if (x === "hundred") cur = (cur || 1) * 100; else { all += (cur || 1) * MUL[x]; cur = 0; } }
  return { value: all + cur, words: w.join(" ") }; }
