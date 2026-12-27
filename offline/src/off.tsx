// Takes the place of the Talio parts that need the internet or are left out of the offline apps.
const A = (window as any).aegis, bytesOf = async (file) => new Uint8Array(await file.arrayBuffer()), say = (t) => (window as any).__say(t);
// Paperless. Signing it yourself happens in the PDF app, on this computer. Other people's signatures and approvals are
// online: the PDF is put in Documents/Aegis/Paperless and Talio opens in the browser, to choose it there.
export async function sendToPaperless(file, action = "file", from = "") {
  if (action === "signSelf") return openWith(file, "pdf", "sign"); if (action === "email") return mailPdf(file);
  const { name } = await A.paperless({ name: file.name, bytes: await bytesOf(file) });
  say(`${name} is in Documents \u203a Aegis \u203a Paperless. Talio is opening in your browser: go to Paperless \u203a Scan & Digitise, choose the file, then ${action === "approve" ? "send it for approval" : action === "file" ? "file it" : "send it to be signed"}.`); }
export async function paperlessRequests() { await A.paperless(null); say("Talio is opening in your browser: go to Paperless \u203a Document box to see your requests."); }
export async function mailPdf(file) { const { name } = await A.mail({ name: file.name, bytes: await bytesOf(file) }); say(`${name} is ready in the folder that opened. Your mail program has a new message: drag the PDF into it.`); }
// Opens a finished file in another Aegis app (main.js openIn).
export async function openWith(file, app, run = "") { try { const r = await A.openOther({ name: file.name, bytes: await bytesOf(file), app, run });
    say(r.app ? `${r.name} is open in ${r.app}.` : r.err ? `${r.name} is in Documents \u203a Aegis. ${r.missing ? `Install ${r.missing} to open it.` : "No program on this computer opens it yet."}` : `${r.name} is open in this computer's own program${r.missing ? `, because ${r.missing} isn't installed. Install it to ${run === "sign" ? "sign" : "edit"} the file in Aegis` : ""}.`); }
  catch (e) { say((e && e.message) || "That file couldn't be opened."); } }
export const signable = () => false;
export const sendMail = async () => ({ ok: false, why: "Sending many emails at once needs Talio online." });
export const trackUse = () => {}, trackError = () => {}, curApp = () => "offline";
export const meN = () => "Me", meU = () => "me";
export const HistoryButton = () => null, FileHistory = () => null;
// Going to another Talio page (Paperless › My Requests).
export const openPage = () => paperlessRequests(), pagesOf = () => [];
// Talio's sign-in, database and staff-record parts (src/lib/live.ts loads them only when signed in): none of it is here.
export const tassistOnAt = () => false, offClaude = () => false;
// Talio's own CSV reader (src/procurement/ProImport.tsx), without the Procurement system it lives in.
export function parseCsv(text) {
  const rows: string[][] = [], t = String(text).replace(/^\uFEFF/, ""); let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === "," || c === ";" || c === "\t") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; } else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim()));
}
export const SUITE: any[] = [], sysOf = () => null;
