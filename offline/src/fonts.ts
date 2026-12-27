// Quill and Stage draw every letter themselves, with their own few fonts. This gives them the fonts of this computer that the open
// documents use (Calibri, Phetsarath OT, Leelawadee UI…), so a file looks as it does in Word and PowerPoint, and a font for
// each script they have none for, so Thai, Chinese, Japanese or Korean are never empty boxes. The rest of the computer's fonts follow
// while nobody is typing, for the font list, up to ROOM in all: every font of a computer took more than 1 GB. (Sumbook's engine
// takes no fonts: it shows every cell in its own, and keeps the font's name in the file.)
const CJK: [RegExp, string[]][] = [
  [/[\u3040-\u30ff]/, ["Yu Gothic", "Hiragino Sans", "Meiryo", "MS Gothic", "Noto Sans CJK JP"]],
  [/[\uac00-\ud7af\u1100-\u11ff]/, ["Malgun Gothic", "Apple SD Gothic Neo", "Noto Sans CJK KR"]],
  [/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/, ["Microsoft YaHei", "PingFang SC", "SimSun", "Hiragino Sans GB", "Noto Sans CJK SC", "Microsoft JhengHei"]],
  [/[\u1780-\u17ff]/, ["Khmer UI", "Leelawadee UI", "Khmer Sangam MN", "Noto Sans Khmer"]],
  [/[\u1000-\u109f]/, ["Myanmar Text", "Myanmar Sangam MN", "Noto Sans Myanmar"]]];
const STYLES = /^(regular|normal|roman|book|bold|italic|oblique|bold italic|bold oblique)$/i, MAX = 40 * 1024 * 1024, BIG = 3 * 1024 * 1024, ROOM = 120 * 1024 * 1024;
const b64 = async (b: Blob) => { const u = new Uint8Array(await b.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

export function fontsFor(k: string, frame: () => any) {
  const P = k === "word" ? "wordcraft" : k === "deck" ? "deckcraft" : ""; if (!P) return { need: (t: string) => {}, look: async () => {}, more: async (idle: () => boolean) => {}, first: async (b: Uint8Array) => {} };
  const seen = new Set<string>(); let all: any = null, chain: Promise<any> = Promise.resolve();
  const api = () => { const w = frame(); return w && w[P] && w[P].execute ? w[P] : null; }, un = (r) => (r && r.result !== undefined ? r.result : r);
  const installed = async () => all || (all = await (window as any).queryLocalFonts().catch(() => []));
  const add = async (blob: Blob, name: string) => { const a = api(); if (a && blob.size && blob.size < MAX) try { await a.execute("font.add", { data: await b64(blob), name }); } catch (e) { /* it has that font already, or can't read it */ } };
  const family = async (f: string, only = false) => { const l = (await installed()).filter(x => x.family.toLowerCase() === f.toLowerCase() && STYLES.test(x.style)); for (const x of only ? l.filter(x => /^(regular|normal|book)$/i.test(x.style)).slice(0, 1) : l.slice(0, 4)) await add(await x.blob(), `${x.postscriptName}.ttf`); return l.length > 0; };
  const ready = async () => { for (let i = 0; i < 240 && !api(); i++) await new Promise(z => setTimeout(z, 250)); await new Promise(z => setTimeout(z, 300)); }; chain = ready();
  const step = (f) => (chain = chain.then(f).catch((e) => { console.warn("fonts:", (e && e.message) || e); }));
  // The script of what is typed or in an opened file.
  const need = (t: string) => { CJK.forEach(([re, names], i) => { if (seen.has(`#${i}`) || !re.test(t)) return; seen.add(`#${i}`); step(async () => { for (const n of names) if (await family(n, true)) return; }); });
    if (!seen.has("#thai") && /[\u0e01-\u0e5b]/.test(t)) { seen.add("#thai"); step(async () => { for (const s of ["Regular", "Bold"]) { const r = await fetch(`./vendor/fonts/NotoSansThai-${s}.ttf`); if (r.ok) await add(await r.blob(), `NotoSansThai-${s}.ttf`); } }); } };
  // The fonts the open documents name.
  const look = () => step(async () => { const a = api(); if (!a) return; const r = un(await a.execute(k === "word" ? "font.missing" : "font.used", {})), l: string[] = k === "word" ? (r.missing || []).map(x => x.font) : Array.isArray(r) ? r : [];
    for (const f of l.slice(0, 40)) { const n = String(f).toLowerCase(); if (seen.has(n)) continue; seen.add(n); await family(String(f)); } });
  // Before a file opens: its own fonts and scripts, because Stage doesn't draw a slide again when a font comes later.
  const first = async (bytes: Uint8Array) => { const w = await wordsOf(bytes); need(w.text); for (const n of w.fonts) if (!seen.has(n.toLowerCase())) { seen.add(n.toLowerCase()); step(() => family(n)); } await Promise.race([chain, new Promise(z => setTimeout(z, 8000))]); };
  need("\u0e01"); // Thai is always there, for typing
  // The other fonts, a few at a time: the ones people choose from, not the very big ones (those come when a document uses them).
  let queue: any = null, used = 0; const more = (idle: () => boolean) => step(async () => { if (!queue) queue = (await installed()).filter(x => STYLES.test(x.style) && !seen.has(x.family.toLowerCase()) && !/^\.|emoji|symbol|icons|mdl2|CJK/i.test(x.family)).sort((a, b) => a.family.localeCompare(b.family));
    for (let n = 0; n < 6 && queue.length && used < ROOM && idle(); n++) { const x = queue.shift(); if (seen.has(x.family.toLowerCase())) continue; const b = await x.blob(); if (b.size > BIG) continue; used += b.size; await add(b, `${x.postscriptName}.ttf`); } });
  return { need, look, more, first };
}
// The words in an Office file, to see which scripts it has, and the fonts it names.
export async function wordsOf(bytes: Uint8Array) { let text = ""; const fonts = new Set<string>();
  try { const JSZip = (await import("jszip")).default, z = await JSZip.loadAsync(bytes); for (const n of Object.keys(z.files)) { if (!/^(word|ppt)\/.*\.xml$/.test(n) || text.length > 8e6) continue; const x = await z.files[n].async("string"), theme = /theme/i.test(n);
      if (!/fontTable/i.test(n)) for (const m of x.matchAll(theme ? /<a:(?:latin|ea|cs) typeface="([^"+]+)"/g : /(?:typeface|w:ascii|w:hAnsi|w:cs|w:eastAsia)="([^"+]+)"/g)) if (fonts.size < 30) fonts.add(m[1]);
      if (!theme && !/styles|fontTable/i.test(n)) text += x; } } catch (e) {} return { text, fonts: [...fonts] }; }
