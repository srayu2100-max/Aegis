// Reads and writes the .zip that a .docx is, with the browser's own compression. Small on purpose: no zip64, no passwords.
const pipe = async (b: Uint8Array, s: any) => new Uint8Array(await new Response(new Blob([b as any]).stream().pipeThrough(s)).arrayBuffer());
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = (b: Uint8Array) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const MAX = 200 * 1024 * 1024; // what one file may open out to

export async function unzip(b: Uint8Array): Promise<Map<string, Uint8Array>> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), out = new Map<string, Uint8Array>(); let e = b.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error("This isn't a Word document (.docx).");
  let p = v.getUint32(e + 16, true), all = 0; const n = v.getUint16(e + 10, true);
  for (let i = 0; i < n; i++) { if (v.getUint32(p, true) !== 0x02014b50) throw new Error("The document is damaged.");
    const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
    if ((all += v.getUint32(p + 24, true)) > MAX) throw new Error("The document is too large.");
    const from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), data = b.subarray(from, from + size);
    if (!name.endsWith("/")) out.set(name, how === 0 ? data.slice() : await pipe(data, new (globalThis as any).DecompressionStream("deflate-raw")));
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
  return out;
}

export async function zip(files: Map<string, Uint8Array>): Promise<Uint8Array> {
  const parts: Uint8Array[] = [], dir: Uint8Array[] = []; let at = 0;
  for (const [name, data] of files) { const nm = new TextEncoder().encode(name), c = await pipe(data, new (globalThis as any).CompressionStream("deflate-raw")), h = new Uint8Array(30 + nm.length), v = new DataView(h.buffer), k = crc(data);
    const common = (w: DataView, o: number) => { w.setUint16(o, 20, true); w.setUint16(o + 2, 0x800, true); w.setUint16(o + 4, 8, true); w.setUint16(o + 6, 0, true); w.setUint16(o + 8, 0x21, true); w.setUint32(o + 10, k, true); w.setUint32(o + 14, c.length, true); w.setUint32(o + 18, data.length, true); w.setUint16(o + 22, nm.length, true); };
    v.setUint32(0, 0x04034b50, true); common(v, 4); h.set(nm, 30); parts.push(h, c);
    const d = new Uint8Array(46 + nm.length), w = new DataView(d.buffer); w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); common(w, 6); w.setUint32(42, at, true); d.set(nm, 46); dir.push(d); at += h.length + c.length; }
  const len = dir.reduce((s, d) => s + d.length, 0), end = new Uint8Array(22), v = new DataView(end.buffer); v.setUint32(0, 0x06054b50, true); v.setUint16(8, dir.length, true); v.setUint16(10, dir.length, true); v.setUint32(12, len, true); v.setUint32(16, at, true);
  const all = [...parts, ...dir, end], out = new Uint8Array(all.reduce((s, d) => s + d.length, 0)); let o = 0; for (const x of all) { out.set(x, o); o += x.length; } return out;
}
