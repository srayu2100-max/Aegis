// Takes the place of the Talio parts that need the internet or are left out of the offline apps.
const say = "isn't part of the offline app. Use it in Aegis, online.";
export const sendToPaperless = () => { alert(`Paperless ${say}`); };
export const signable = () => false;
export const sendMail = async () => ({ ok: false, why: "Sending email needs Aegis online. The PDF can be saved with Create PDF and attached in your own mail program." });
export const trackUse = () => {}, trackError = () => {}, curApp = () => "offline";
export const meN = () => "Me", meU = () => "me";
export const ReadBox = () => <p className="text-sm p-2">Reading scans (OCRX) {say}</p>;
export const HistoryButton = () => null, FileHistory = () => null;
export const OFFICE_TABS: [string, string][] = [["pdf", "PDF"]];
// Going to another Talio page (Paperless › My Requests).
export const openPage = () => sendToPaperless(), pagesOf = () => [];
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
