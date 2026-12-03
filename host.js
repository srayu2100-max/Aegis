// The local store for Talio Secure Office on Windows and Mac (put first in the page by main.js).
//
// On claude.ai Talio gets its records, who is using it and downloads from the page's host (window.claude); on the
// owner's Cloudflare it gets them from Supabase (Talio-Enterprise-Suite src/lib/sbhost.ts). In this app they are
// kept on this computer instead, in the app's own storage (IndexedDB), and nothing goes over the network.
// The same calls as sbhost.ts: doc / collection / where("==") / limit / get / set / update (merged like
// talio.jmerge) / delete / add / onSnapshot.
(() => {
  if (window.claude) return;
  window.__TALIO_DESKTOP = true;
  const DB_NAME = "talio-secure-office", STORE = "docs";
  const store = new Map();
  const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
  const parentOf = (p) => p.split("/").slice(0, -1).join("/");
  const merge = (a, b) => { if (!b || typeof b !== "object" || Array.isArray(b)) return b;
    const o = a && typeof a === "object" && !Array.isArray(a) ? { ...a } : {};
    for (const k of Object.keys(b)) { const v = b[k]; o[k] = v && typeof v === "object" && !Array.isArray(v) ? merge(o[k], v) : v; }
    return o; };
  const newId = () => { const a = crypto.getRandomValues(new Uint8Array(15)); return Array.from(a, (x) => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"[x % 62]).join(""); };

  // ---- the records on disk ----
  let idb = null;
  const opened = new Promise((resolve) => {
    let req; try { req = indexedDB.open(DB_NAME, 1); } catch (e) { resolve(); return; }
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onerror = () => resolve();
    req.onsuccess = () => { idb = req.result;
      const all = idb.transaction(STORE, "readonly").objectStore(STORE).openCursor();
      all.onsuccess = () => { const c = all.result; if (c) { store.set(String(c.key), c.value); c.continue(); } else resolve(); };
      all.onerror = () => resolve(); };
  });
  const save = (path, value) => new Promise((resolve, reject) => {
    if (!idb) { resolve(); return; }
    const tx = idb.transaction(STORE, "readwrite"), os = tx.objectStore(STORE);
    if (value === undefined) os.delete(path); else os.put(value, path);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(Object.assign(new Error((tx.error && tx.error.message) || "The record couldn't be saved on this computer."), { code: tx.error && tx.error.name === "QuotaExceededError" ? "quota_exceeded" : "unavailable" }));
  });

  // ---- live lists ----
  const subs = new Set();
  let bc = null; try { bc = new BroadcastChannel("talio-secure-office"); } catch (e) {}
  const tell = (path) => setTimeout(() => subs.forEach((s) => { if (s.kind === "doc" ? s.path === path : parentOf(path) === s.path) s.read(); }), 0);
  // Another window of the app (a document opened beside this one) wrote a record: take it and refresh.
  if (bc) bc.onmessage = (e) => { const m = e.data || {}; if (!m.path) return; if (m.value === undefined) store.delete(m.path); else store.set(m.path, m.value); tell(m.path); };
  const changed = (path) => { tell(path); if (bc) try { bc.postMessage({ path, value: store.has(path) ? store.get(path) : undefined }); } catch (e) {} };
  const watch = (kind, path, get, next, onErr) => { const s = { kind, path, read: () => get().then(next, (e) => onErr && onErr(e)) }; subs.add(s); s.read(); return () => subs.delete(s); };

  // ---- the same shape as sbhost.ts ----
  const docSnap = (path) => { const exists = store.has(path); return { id: path.split("/").pop(), exists, ref: null, data: () => (exists ? clone(store.get(path)) : undefined) }; };
  function doc(path) {
    const get = async () => { await opened; return docSnap(path); };
    const put = async (v) => { store.set(path, v); await save(path, v); changed(path); };
    return { id: path.split("/").pop(), path, get,
      set: async (v) => { await opened; await put(clone(v) || {}); },
      update: async (v) => { await opened; if (!store.has(path)) throw Object.assign(new Error("not found"), { code: "not_found" }); await put(merge(store.get(path), clone(v) || {})); },
      delete: async () => { await opened; store.delete(path); await save(path, undefined); changed(path); },
      onSnapshot: (next, onErr) => watch("doc", path, get, next, onErr),
      collection: (sub) => collection(`${path}/${sub}`),
      get parent() { return collection(parentOf(path)); } };
  }
  function query(col, eq, lim) {
    const get = async () => { await opened;
      let docs = [...store.keys()].filter((k) => parentOf(k) === col).sort().map(docSnap);
      if (eq) docs = docs.filter((d) => { const v = d.data() || {}; return Object.keys(eq).every((f) => JSON.stringify(v[f]) === JSON.stringify(eq[f])); });
      if (lim != null) docs = docs.slice(0, lim);
      return { docs, empty: !docs.length, size: docs.length }; };
    return { where: (f, op, v) => { if (op !== "==") throw Object.assign(new Error(`where(${op}) is not available`), { code: "unavailable" }); return query(col, { ...(eq || {}), [f]: v }, lim); },
      limit: (n) => query(col, eq, n), get, onSnapshot: (next, onErr) => watch("col", col, get, next, onErr) };
  }
  function collection(col) {
    const q = query(col, null, null);
    return { ...q, id: col.split("/").pop(), path: col, doc: (id) => doc(`${col}/${id || newId()}`),
      add: async (v) => { const d = doc(`${col}/${newId()}`); await d.set(v); return d; } };
  }

  // The person using this computer owns their copy: they make the first Central administrator on the sign-in page.
  let uid = null; try { uid = localStorage.getItem("talio_desktop_uid"); if (!uid) { uid = "desktop-" + newId(); localStorage.setItem("talio_desktop_uid", uid); } } catch (e) { uid = "desktop"; }
  const user = { id: async () => uid, canEdit: async () => true, isOwner: async () => true };

  const downloads = { save: async ({ filename, data }) => {
    const blob = data instanceof Blob ? data : new Blob([data]), url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = filename || "download"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000); return true; } };

  const caps = { db: { doc, collection }, user, downloads };
  window.claude = { use: async (k) => { if (k === "db") await opened; return caps[k] || null; } };
})();
