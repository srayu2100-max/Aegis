// Takes the place of the Talio parts that need the internet or are left out of the offline apps.
const A = (window as any).aegis, bytesOf = async (file) => new Uint8Array(await file.arrayBuffer()), say = (t) => (window as any).__say(t);
// Paperless. Signing it yourself happens in the PDF app, on this computer. The rest is Talio's: the document opens in the
// Talio window (main.js). When Talio can't be reached there, the person saves it where they choose and the browser opens.
export async function sendToPaperless(file, action = "file", from = "") {
  if (action === "signSelf") return openWith(file, "pdf", "sign"); if (action === "email") return mailPdf(file);
  say(`Opening ${file.name} in Talio…`); const r = await A.paperless({ name: file.name, bytes: await bytesOf(file), action }), what = action === "approve" ? "send it for approval" : action === "file" ? "file it" : "choose who signs";
  if (!r.name) return say("Not sent."); say(r.talio ? `${r.name} is in the Talio window. Sign in there if it asks, then ${what}.` : `Talio couldn't take ${r.name} directly, so it's saved in ${r.at}. In Talio, go to Paperless \u203a Scan & Digitise, choose the file, then ${what}.`); }
export async function paperlessRequests() { say("Opening Talio…"); const r = await A.paperless(null); say(r.talio ? "Your requests open in the Talio window. Sign in there if it asks." : "Talio is opening in your browser: go to Paperless \u203a Document box to see your requests."); }
export async function mailPdf(file) { const r = await A.mail({ name: file.name, bytes: await bytesOf(file) }); if (r.name) say(r.courier ? `${r.name} is attached to a new message in Courier.` : r.talio ? `${r.name} is attached to a new email in the Talio window. Sign in there if it asks.` : `${r.name} is ready in the folder that opened. Your mail program has a new message: drag the PDF into it.`); }
// Sumbook's Send Emails: the messages Talio would send, one for each row.
export async function mailMany(list) { say("Opening Talio…"); say(await A.mails(list) ? `${list.length} email${list.length === 1 ? " is" : "s are"} ready in the Talio window. Sign in there if it asks, check the first one, then press Send.` : "Talio couldn't be reached. Check the internet connection and try again."); }
// Opens a finished file in another Aegis app (main.js openIn).
// place: the folder it was just saved in. Without one, the Save window asks first.
export async function openWith(file, app, run = "", place: any = null) { try { const r = await A.openOther({ name: file.name, bytes: await bytesOf(file), app, run, ...(place ? { folder: place.folder || "", saved: true } : {}) });
    if (!r.name) return say("Not saved, so it wasn't opened."); say(r.app ? `${r.name} is open in ${r.app}.` : r.err ? `${r.name} is saved in ${r.at}. ${r.missing ? `Install ${r.missing} to open it.` : "No program on this computer opens it yet."}` : `${r.name} is open in this computer's own program${r.missing ? `, because ${r.missing} isn't installed. Install it to ${run === "sign" ? "sign" : "edit"} the file in Aegis` : ""}.`); }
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
