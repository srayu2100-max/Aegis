// OCRX's Tesseract worker (6 Dec 2026). The published Talio may no longer hold .gz files, so the language data added
// since is kept beside the others as base64 text (<code>.traineddata.gz.b64.txt, the same gzipped bytes). Tesseract
// asks for <code>.traineddata.gz; this hands it the text's bytes where that file is there, and the .gz otherwise
// (English and Thai, kept as they were published). Nothing is fetched from outside Talio.
const real = self.fetch.bind(self);
self.fetch = async (url, opts) => {
  const u = String(url);
  if (/\.traineddata\.gz$/.test(u)) {
    const r = await real(u + ".b64.txt", opts);
    if (r.ok) { const bin = atob((await r.text()).replace(/\s+/g, "")), a = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
      return new Response(a, { status: 200 }); }
  }
  return real(url, opts);
};
importScripts("worker.min.js");
