// A small database in the app itself (IndexedDB), with the few calls Talio's AutoSave drafts use (src/pdf/inuse.ts), so
// work that wasn't saved before a crash or power cut is offered back.
const dbp = new Promise<IDBDatabase>((res, rej) => { const r = indexedDB.open("aegis-offline", 1); r.onupgradeneeded = () => r.result.createObjectStore("d"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const run = async (mode, f) => { const st = (await dbp).transaction("d", mode).objectStore("d"), q = f(st); return new Promise<any>((res, rej) => { q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); };
const snap = (p, v) => ({ id: p.split("/").pop(), exists: v !== undefined, data: () => v });
export const db = {
  doc: (p) => ({ get: async () => snap(p, await run("readonly", s => s.get(p))), set: (v) => run("readwrite", s => s.put(JSON.parse(JSON.stringify(v)), p)), delete: () => run("readwrite", s => s.delete(p)),
    update: async (v) => { const old = await run("readonly", s => s.get(p)); return run("readwrite", s => s.put({ ...(old || {}), ...JSON.parse(JSON.stringify(v)) }, p)); }, onSnapshot: (f) => { run("readonly", s => s.get(p)).then(v => f(snap(p, v))); return () => {}; } }),
  collection: (c) => { const get = async () => { const r = IDBKeyRange.bound(`${c}/`, `${c}/\uffff`), ks = await run("readonly", s => s.getAllKeys(r)), vs = await run("readonly", s => s.getAll(r)); return { docs: ks.map((k, i) => snap(k, vs[i])) }; }; return { get, onSnapshot: (f) => { get().then(f); return () => {}; } }; },
};
