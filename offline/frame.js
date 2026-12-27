// Added to each office app's page: tells the window which files its own Open button picked or were dropped on it (see src/store.ts, picked).
(() => { const click = HTMLInputElement.prototype.click, told = new WeakSet(), tell = (l) => { const n = Array.from(l || []); if (n.length) parent.postMessage({ type: "aegis:picked", files: n }, location.origin); };
  HTMLInputElement.prototype.click = function () { if (this.type === "file" && !told.has(this)) { told.add(this); this.addEventListener("change", () => tell(this.files), true); } return click.call(this); };
  addEventListener("drop", (e) => tell(e.dataTransfer && e.dataTransfer.files), true); })();
