// Added to each office app's page: tells the window which files its own Open button picked (see src/store.ts, unsure).
(() => { const click = HTMLInputElement.prototype.click, told = new WeakSet(), tell = (l) => { const n = Array.from(l || []).map(f => f.name); if (n.length) parent.postMessage({ type: "aegis:picked", names: n }, location.origin); };
  HTMLInputElement.prototype.click = function () { if (this.type === "file" && !told.has(this)) { told.add(this); this.addEventListener("change", () => tell(this.files), true); } return click.call(this); };
  addEventListener("drop", (e) => tell(e.dataTransfer && e.dataTransfer.files), true); })();
