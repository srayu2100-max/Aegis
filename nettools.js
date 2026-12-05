// NetConfig's network tools in the desktop app (owner, 5 Dec 2026: "X Server it is the Tftpd64 … please make it working",
// "IP Scann, i want, the curent one not working well" with a picture of LanScan, and the Network Toolbox "not practical").
// A web page can't ping, scan or run servers; the app does it here, from this computer, and passes the results to the
// page (preload.js › talioDesktop.net). Only Node's own modules and the computer's own ping / traceroute / arp commands
// are used: nothing to buy or download.
//
//   Ping, Traceroute       the computer's ping and tracert / traceroute, line by line
//   Port scan              TCP connect to each port (open / closed / no answer)
//   LAN scan               like LanScan: ping every address of a range, then the computer's ARP table (MAC address),
//                          the name from DNS, mDNS (Bonjour, .local) and NetBIOS (Windows / SMB name), optional ports
//   TFTP server            like Tftpd64's TFTP server: send and receive files (firmware, configs) from a folder
//   Syslog server          like Tftpd64's Syslog server: every message devices send, live
const { ipcMain, dialog, app, BrowserWindow } = require("electron");
const { spawn, execFile } = require("child_process");
const dgram = require("dgram");
const net = require("net");
const dns = require("dns");
const os = require("os");
const fs = require("fs");
const path = require("path");

const WIN = process.platform === "win32", MAC = process.platform === "darwin";
const send = (wc, ch, ...a) => { if (wc && !wc.isDestroyed()) wc.send(ch, ...a); };
const ipNum = (ip) => String(ip).split(".").reduce((n, x) => n * 256 + (+x || 0), 0) >>> 0;
const numIp = (n) => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join(".");
const isIp = (s) => /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/.test(String(s || ""));
const normMac = (m) => { const p = String(m || "").toLowerCase().split(/[:-]/); return p.length === 6 && p.every((x) => /^[0-9a-f]{1,2}$/.test(x)) ? p.map((x) => x.padStart(2, "0")).join(":") : ""; };
const jobs = new Map();   // job id -> { stop() }

// ---------- this computer's networks ----------
function interfaces() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) for (const a of list || []) {
    if (a.family !== "IPv4" && a.family !== 4) continue;
    if (a.internal) continue;
    const bits = a.cidr ? +a.cidr.split("/")[1] : 24, mask = bits ? (0xffffffff << (32 - bits)) >>> 0 : 0, base = (ipNum(a.address) & mask) >>> 0;
    const size = 2 ** (32 - bits), first = size > 2 ? base + 1 : base, last = size > 2 ? base + size - 2 : base + size - 1;
    out.push({ name, ip: a.address, mac: normMac(a.mac), cidr: `${numIp(base)}/${bits}`, from: numIp(first), to: numIp(last) });
  }
  return out;
}

// ---------- ping ----------
const pingArgs = (host, count, waitMs) => WIN ? ["-n", String(count), "-w", String(waitMs), host] : MAC ? ["-c", String(count), "-W", String(waitMs), host] : ["-c", String(count), "-W", String(Math.max(1, Math.round(waitMs / 1000))), host];
const pingTime = (line) => { const m = String(line).match(/[=<]\s*([\d.]+)\s*ms/i); return m ? +m[1] : null; };
const pingAlive = (line) => /ttl[=\s]/i.test(line) && /(bytes from|reply from|from \d|[=<]\s*[\d.]+\s*ms)/i.test(line);
function pingOnce(host, waitMs = 1000) {
  return new Promise((resolve) => {
    execFile("ping", pingArgs(host, 1, waitMs), { timeout: waitMs + 3000, windowsHide: true }, (err, stdout) => {
      const lines = String(stdout || "").split(/\r?\n/), hit = lines.find(pingAlive);
      resolve(hit ? { alive: true, ms: pingTime(hit) } : { alive: false });
    });
  });
}
function streamCmd(wc, id, cmd, args, onLine) {
  return new Promise((resolve) => {
    let p; try { p = spawn(cmd, args, { windowsHide: true }); } catch (e) { send(wc, "net:line", id, `${cmd} couldn't start: ${e.message}`); return resolve({ ok: false }); }
    jobs.set(id, { stop: () => { try { p.kill(); } catch (e) {} } });
    let buf = "";
    const take = (d) => { buf += d.toString(); const ls = buf.split(/\r?\n/); buf = ls.pop(); for (const l of ls) { if (onLine) onLine(l); send(wc, "net:line", id, l); } };
    p.stdout.on("data", take); p.stderr.on("data", take);
    p.on("error", (e) => send(wc, "net:line", id, e.code === "ENOENT" ? `This computer has no ${cmd} command.` : `${cmd}: ${e.message}`));
    p.on("close", (code) => { if (buf) send(wc, "net:line", id, buf); jobs.delete(id); send(wc, "net:end", id, { code }); resolve({ ok: true, code }); });
  });
}
async function ping(wc, id, o) {
  const host = String(o.host || "").trim(); if (!/^[\w.:-]+$/.test(host)) return { ok: false, message: "Type an address or a name, like 192.168.1.1." };
  streamCmd(wc, id, "ping", pingArgs(host, Math.min(Math.max(+o.count || 4, 1), 100), 1000));
  return { ok: true };
}
async function trace(wc, id, o) {
  const host = String(o.host || "").trim(); if (!/^[\w.:-]+$/.test(host)) return { ok: false, message: "Type an address or a name, like 1.1.1.1." };
  if (WIN) streamCmd(wc, id, "tracert", ["-d", "-w", "1000", "-h", "30", host]);
  else streamCmd(wc, id, MAC ? "/usr/sbin/traceroute" : "traceroute", ["-n", "-w", "1", "-q", "1", "-m", "30", host]);
  return { ok: true };
}

// ---------- TCP port scan ----------
const SERVICES = { 21: "FTP", 22: "SSH", 23: "Telnet", 25: "SMTP", 53: "DNS", 80: "HTTP", 110: "POP3", 135: "RPC", 139: "NetBIOS", 143: "IMAP", 161: "SNMP", 443: "HTTPS", 445: "SMB", 515: "LPD printer", 548: "AFP", 554: "RTSP camera", 631: "IPP printer", 830: "NETCONF", 993: "IMAPS", 1433: "SQL Server", 1883: "MQTT", 3306: "MySQL", 3389: "RDP", 5000: "UPnP / NAS", 5060: "SIP phone", 5432: "PostgreSQL", 5900: "VNC", 8000: "HTTP alt", 8080: "HTTP alt", 8291: "MikroTik Winbox", 8443: "HTTPS alt", 9100: "Printer (RAW)" };
const COMMON = [21, 22, 23, 25, 53, 80, 110, 135, 139, 143, 443, 445, 515, 548, 554, 631, 830, 993, 1433, 3306, 3389, 5000, 5060, 5432, 5900, 8000, 8080, 8291, 8443, 9100];
function parsePorts(s) {
  const out = new Set(); for (const part of String(s || "").split(/[\s,]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/); if (!m) continue; const a = +m[1], b = m[2] ? +m[2] : a;
    for (let p = Math.max(1, Math.min(a, b)); p <= Math.min(65535, Math.max(a, b)) && out.size < 10000; p++) out.add(p);
  }
  return [...out];
}
function tcpProbe(host, port, ms = 1200) {
  return new Promise((resolve) => {
    const s = new net.Socket(); let done = false;
    const end = (state) => { if (done) return; done = true; s.destroy(); resolve(state); };
    s.setTimeout(ms); s.once("connect", () => end("open")); s.once("timeout", () => end("filtered")); s.once("error", (e) => end(e.code === "ECONNREFUSED" ? "closed" : "filtered"));
    s.connect(port, host);
  });
}
async function pool(items, n, fn, stopped) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length && !stopped()) { const x = items[i++]; await fn(x); } })); }
async function ports(wc, id, o) {
  const host = String(o.host || "").trim(); if (!/^[\w.:-]+$/.test(host)) return { ok: false, message: "Type an address or a name." };
  const list = o.ports ? parsePorts(o.ports) : COMMON; if (!list.length) return { ok: false, message: "Type ports like 22,80,443 or 1-1024." };
  let stop = false; jobs.set(id, { stop: () => { stop = true; } });
  (async () => {
    let addr = host; if (!isIp(host)) { try { addr = (await dns.promises.lookup(host, 4)).address; } catch (e) { send(wc, "net:line", id, `${host} couldn't be found.`); send(wc, "net:end", id, {}); jobs.delete(id); return; } }
    send(wc, "net:line", id, `Scanning ${list.length} TCP port${list.length === 1 ? "" : "s"} on ${host}${addr !== host ? ` (${addr})` : ""}…`);
    let done = 0, open = 0;
    await pool(list, 100, async (p) => { const st = await tcpProbe(addr, p); done++; if (st === "open") { open++; send(wc, "net:port", id, { port: p, state: st, service: SERVICES[p] || "" }); } send(wc, "net:progress", id, { done, total: list.length }); }, () => stop);
    send(wc, "net:line", id, stop ? "Stopped." : `Done: ${open} open of ${list.length} scanned.`);
    jobs.delete(id); send(wc, "net:end", id, { open });
  })();
  return { ok: true };
}

// ---------- names: DNS, mDNS (Bonjour) and NetBIOS ----------
const withTimeout = (p, ms, v = "") => Promise.race([p, new Promise((r) => setTimeout(() => r(v), ms))]);
const rdns = (ip) => withTimeout(dns.promises.reverse(ip).then((n) => n[0] || "", () => ""), 2000);
function dnsName(buf, off) {   // reads a (possibly compressed) DNS name
  const parts = []; let jumped = false, end = off, guard = 0;
  while (guard++ < 64) {
    const len = buf[off]; if (len === undefined) break;
    if ((len & 0xc0) === 0xc0) { if (!jumped) end = off + 2; off = ((len & 0x3f) << 8) | buf[off + 1]; jumped = true; continue; }
    if (len === 0) { if (!jumped) end = off + 1; break; }
    parts.push(buf.slice(off + 1, off + 1 + len).toString("utf8")); off += len + 1;
  }
  return { name: parts.join("."), end };
}
function mdnsName(ip, ms = 1500) {   // PTR query for the address, answered by the device itself (Macs, phones, printers)
  return new Promise((resolve) => {
    const q = ip.split(".").reverse().join(".") + ".in-addr.arpa", labels = q.split(".");
    const head = Buffer.from([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), name = Buffer.concat([...labels.map((l) => Buffer.concat([Buffer.from([l.length]), Buffer.from(l)])), Buffer.from([0])]);
    const pkt = Buffer.concat([head, name, Buffer.from([0, 12, 0x80, 1])]);   // PTR, class IN with "unicast answer"
    const s = dgram.createSocket({ type: "udp4", reuseAddr: true }); let done = false;
    const end = (v) => { if (done) return; done = true; try { s.close(); } catch (e) {} resolve(v); };
    s.on("error", () => end(""));
    s.on("message", (m) => { try { const an = m.readUInt16BE(6); if (!an) return; let off = 12; for (let i = m.readUInt16BE(4); i > 0; i--) off = dnsName(m, off).end + 4;
      for (let i = 0; i < an; i++) { const n = dnsName(m, off); off = n.end; const type = m.readUInt16BE(off), rdl = m.readUInt16BE(off + 8); off += 10; if (type === 12) return end(dnsName(m, off).name.replace(/\.$/, "")); off += rdl; } } catch (e) {} });
    s.bind(0, () => { s.send(pkt, 5353, ip, () => {}); s.send(pkt, 5353, "224.0.0.251", () => {}); });
    setTimeout(() => end(""), ms);
  });
}
function netbiosName(ip, ms = 1500) {   // NBSTAT query: the Windows / SMB computer name and workgroup
  return new Promise((resolve) => {
    const name = Buffer.from(" CKAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA\0", "latin1"); name[0] = 32;
    const pkt = Buffer.concat([Buffer.from([0x13, 0x37, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]), name, Buffer.from([0, 0x21, 0, 1])]);
    const s = dgram.createSocket("udp4"); let done = false;
    const end = (v) => { if (done) return; done = true; try { s.close(); } catch (e) {} resolve(v); };
    s.on("error", () => end(null));
    s.on("message", (m) => { try { let off = 12 + 34 + 10; const n = m[off]; off++; let host = "", group = "";
      for (let i = 0; i < n; i++) { const nm = m.slice(off, off + 15).toString("latin1").trim(), suf = m[off + 15], flags = m.readUInt16BE(off + 16); off += 18;
        if (suf === 0 && !(flags & 0x8000) && !host) host = nm; else if (suf === 0 && (flags & 0x8000) && !group) group = nm; }
      end(host ? { name: host, group } : null); } catch (e) { end(null); } });
    s.bind(0, () => s.send(pkt, 137, ip, () => {}));
    setTimeout(() => end(null), ms);
  });
}

// ---------- ARP table (the MAC address of each device this computer has talked to) ----------
// Windows "  192.168.0.1   aa-bb-cc-dd-ee-ff   dynamic", Mac "? (192.168.0.1) at a:b:c:d:e:f on en0", Linux the same or ip neigh.
function parseArp(text) {
  const map = new Map();
  for (const line of String(text || "").split(/\r?\n/)) {
    const ip = (line.match(/\(?((?:\d{1,3}\.){3}\d{1,3})\)?/) || [])[1];
    const mac = normMac((line.match(/(?:[0-9a-f]{1,2}[:-]){5}[0-9a-f]{1,2}/i) || [])[0]);
    if (ip && mac && mac !== "ff:ff:ff:ff:ff:ff" && !/^01:00:5e/.test(mac)) map.set(ip, mac);
  }
  return map;
}
function arpTable() {
  return new Promise((resolve) => {
    const read = (cmd, args) => new Promise((r) => execFile(cmd, args, { timeout: 8000, windowsHide: true, maxBuffer: 4e6 }, (e, out) => r(String(out || ""))));
    (async () => {
      let text = await read(WIN ? "arp" : MAC ? "/usr/sbin/arp" : "arp", ["-a"]);
      if (!WIN && !MAC && !text.trim()) text = await read("ip", ["neigh"]);
      resolve(parseArp(text));
    })();
  });
}

// ---------- LAN scan (like LanScan) ----------
async function scan(wc, id, o) {
  let a = String(o.from || "").trim(), b = String(o.to || "").trim();
  const cidr = String(o.cidr || "").trim().match(/^((?:\d{1,3}\.){3}\d{1,3})\/(\d{1,2})$/);
  if (cidr) { const bits = +cidr[2], mask = bits ? (0xffffffff << (32 - bits)) >>> 0 : 0, base = (ipNum(cidr[1]) & mask) >>> 0, size = 2 ** (32 - bits); a = numIp(size > 2 ? base + 1 : base); b = numIp(size > 2 ? base + size - 2 : base + size - 1); }
  if (!isIp(a) || !isIp(b)) return { ok: false, message: "Type the range as two addresses (192.168.0.1 to 192.168.0.254) or as 192.168.0.0/24." };
  let lo = ipNum(a), hi = ipNum(b); if (lo > hi) [lo, hi] = [hi, lo];
  if (hi - lo > 4095) return { ok: false, message: "That range has more than 4,096 addresses. Scan a /20 or smaller at a time." };
  const portList = o.ports ? (o.ports === true ? COMMON : parsePorts(o.ports)) : [];
  let stop = false; jobs.set(id, { stop: () => { stop = true; } });
  (async () => {
    const all = []; for (let n = lo; n <= hi; n++) all.push(numIp(n));
    const mine = new Map(interfaces().map((i) => [i.ip, i])), alive = new Map();
    let done = 0;
    send(wc, "net:progress", id, { done: 0, total: all.length, phase: "ping" });
    await pool(all, 64, async (ip) => {
      if (mine.has(ip)) alive.set(ip, { ms: 0 }); else { const r = await pingOnce(ip, 800); if (r.alive) alive.set(ip, { ms: r.ms }); }
      done++; if (alive.has(ip)) send(wc, "net:host", id, { ip, ping: true, ms: alive.get(ip).ms, self: mine.has(ip) });
      if (done % 8 === 0 || done === all.length) send(wc, "net:progress", id, { done, total: all.length, phase: "ping" });
    }, () => stop);
    if (stop) { jobs.delete(id); send(wc, "net:end", id, { stopped: true }); return; }
    // Devices that don't answer ping still show in the ARP table once they were asked for.
    const arp = await arpTable();
    for (const [ip, mac] of arp) { const n = ipNum(ip); if (n < lo || n > hi) continue; if (!alive.has(ip)) { alive.set(ip, { ms: null }); send(wc, "net:host", id, { ip, ping: false }); } }
    const found = [...alive.keys()].sort((x, y) => ipNum(x) - ipNum(y));
    let named = 0;
    send(wc, "net:progress", id, { done: 0, total: found.length, phase: "names" });
    await pool(found, 16, async (ip) => {
      const self = mine.get(ip);
      const [dn, md, nb] = await Promise.all([rdns(ip), mdnsName(ip), netbiosName(ip)]);
      const row = { ip, mac: self ? self.mac : arp.get(ip) || "", dns: dn, mdns: md, netbios: nb ? nb.name : "", group: nb ? nb.group : "", self: !!self };
      if (portList.length) { const open = []; await pool(portList, 50, async (p) => { if ((await tcpProbe(ip, p, 800)) === "open") open.push(p); }, () => stop); row.ports = open.sort((x, y) => x - y).map((p) => ({ port: p, service: SERVICES[p] || "" })); }
      send(wc, "net:host", id, row); named++;
      send(wc, "net:progress", id, { done: named, total: found.length, phase: "names" });
    }, () => stop);
    jobs.delete(id); send(wc, "net:end", id, { found: found.length, stopped: stop });
  })();
  return { ok: true };
}

// ---------- TFTP server (RFC 1350, with blksize / tsize / timeout options, RFC 2347-2349) ----------
const tftp = { sock: null, port: 69, root: "", allowWrite: true, wc: null, peers: new Map() };
const tlog = (ev) => send(tftp.wc, "net:tftp", { at: Date.now(), ...ev });
function tftpError(sock, rinfo, code, msg) { const m = Buffer.from(msg); const b = Buffer.alloc(5 + m.length); b.writeUInt16BE(5, 0); b.writeUInt16BE(code, 2); m.copy(b, 4); b[4 + m.length] = 0; sock.send(b, rinfo.port, rinfo.address); }
function tftpRequest(msg, rinfo) {
  const op = msg.readUInt16BE(0), parts = msg.slice(2).toString("latin1").split("\0");
  const file = parts[0] || "", mode = String(parts[1] || "octet").toLowerCase(), opts = {};
  for (let i = 2; i + 1 < parts.length; i += 2) if (parts[i]) opts[parts[i].toLowerCase()] = parts[i + 1];
  const who = `${rinfo.address}:${rinfo.port}`;
  // A fresh socket on its own port for this transfer (the TFTP way), so many devices can transfer at once.
  const s = dgram.createSocket("udp4");
  s.on("error", (e) => { tlog({ kind: "error", who, file, message: e.message }); try { s.close(); } catch (x) {} });
  s.bind(0, () => {
    const rel = file.replace(/\\/g, "/").replace(/^\/+/, ""), full = path.resolve(tftp.root, rel);
    if (!tftp.root || !(full === tftp.root || full.startsWith(tftp.root + path.sep)) || !rel) { tftpError(s, rinfo, 2, "Access violation"); tlog({ kind: "error", who, file, message: "refused: the file is outside the TFTP folder" }); return s.close(); }
    if (mode !== "octet" && mode !== "netascii") { tftpError(s, rinfo, 0, "Only octet and netascii"); return s.close(); }
    const blk = Math.min(Math.max(+opts.blksize || 512, 8), 65464), tmo = Math.min(Math.max(+opts.timeout || 3, 1), 255) * 1000;
    const oack = {}; if (opts.blksize) oack.blksize = String(blk); if (opts.timeout) oack.timeout = String(tmo / 1000);
    const sendOack = (extra) => { const o = { ...oack, ...extra }; const keys = Object.keys(o); if (!keys.length) return false; const body = Buffer.from(keys.map((k) => `${k}\0${o[k]}\0`).join(""), "latin1"); const b = Buffer.alloc(2 + body.length); b.writeUInt16BE(6, 0); body.copy(b, 2); s.send(b, rinfo.port, rinfo.address); return b; };
    if (op === 1) {   // read: send the file to the device
      let data; try { data = fs.readFileSync(full); } catch (e) { tftpError(s, rinfo, 1, "File not found"); tlog({ kind: "error", who, file, message: "file not found" }); return s.close(); }
      if (mode === "netascii") data = Buffer.from(data.toString("latin1").replace(/\r?\n/g, "\r\n"), "latin1");
      tlog({ kind: "start", dir: "send", who, file: rel, size: data.length });
      const total = Math.floor(data.length / blk) + 1; let block = 0, last = null, tries = 0, timer = null, lastPct = -1;
      const pkt = (n) => { const chunk = data.slice((n - 1) * blk, n * blk), b = Buffer.alloc(4 + chunk.length); b.writeUInt16BE(3, 0); b.writeUInt16BE(n & 0xffff, 2); chunk.copy(b, 4); return b; };
      const arm = () => { clearTimeout(timer); timer = setTimeout(() => { if (++tries > 5) { tlog({ kind: "error", who, file: rel, message: "the device stopped answering" }); return s.close(); } s.send(last, rinfo.port, rinfo.address); arm(); }, tmo); };
      const next = () => { block++; if (block > total) { clearTimeout(timer); tlog({ kind: "done", dir: "send", who, file: rel, size: data.length }); return s.close(); } last = pkt(block); tries = 0; s.send(last, rinfo.port, rinfo.address); arm();
        const pct = Math.floor((block / total) * 100); if (pct !== lastPct && pct % 5 === 0) { lastPct = pct; tlog({ kind: "progress", dir: "send", who, file: rel, done: Math.min(block * blk, data.length), size: data.length }); } };
      s.on("message", (m, r) => { if (r.port !== rinfo.port || r.address !== rinfo.address) return; const o = m.readUInt16BE(0);
        if (o === 4) { const n = m.readUInt16BE(2); if (n === (block & 0xffff)) next(); }
        else if (o === 5) { clearTimeout(timer); tlog({ kind: "error", who, file: rel, message: `the device cancelled: ${m.slice(4).toString("latin1").replace(/\0.*$/, "")}` }); s.close(); } });
      const o = sendOack("tsize" in opts ? { tsize: String(data.length) } : {}); if (o) { last = o; arm(); } else next();
    } else if (op === 2) {   // write: receive a file from the device (a config backup, for example)
      if (!tftp.allowWrite) { tftpError(s, rinfo, 2, "Uploads are switched off"); tlog({ kind: "error", who, file: rel, message: "refused: receiving files is switched off" }); return s.close(); }
      const parts2 = []; let got = 0, block = 0, timer = null, lastLog = 0;
      tlog({ kind: "start", dir: "receive", who, file: rel, size: +opts.tsize || null });
      const ack = (n) => { const b = Buffer.alloc(4); b.writeUInt16BE(4, 0); b.writeUInt16BE(n & 0xffff, 2); s.send(b, rinfo.port, rinfo.address); };
      const arm = () => { clearTimeout(timer); timer = setTimeout(() => { tlog({ kind: "error", who, file: rel, message: "the device stopped sending" }); s.close(); }, tmo * 6); };
      s.on("message", (m, r) => { if (r.port !== rinfo.port || r.address !== rinfo.address) return; const o = m.readUInt16BE(0);
        if (o === 5) { clearTimeout(timer); tlog({ kind: "error", who, file: rel, message: "the device cancelled" }); return s.close(); }
        if (o !== 3) return; const n = m.readUInt16BE(2);
        if (n === ((block + 1) & 0xffff)) { block++; const d = m.slice(4); parts2.push(d); got += d.length; ack(n); arm();
          if (Date.now() - lastLog > 400) { lastLog = Date.now(); tlog({ kind: "progress", dir: "receive", who, file: rel, done: got, size: +opts.tsize || null }); }
          if (d.length < blk) { clearTimeout(timer); try { fs.mkdirSync(path.dirname(full), { recursive: true }); let out = Buffer.concat(parts2); if (mode === "netascii") out = Buffer.from(out.toString("latin1").replace(/\r\n/g, os.EOL), "latin1"); fs.writeFileSync(full, out); tlog({ kind: "done", dir: "receive", who, file: rel, size: out.length }); }
            catch (e) { tlog({ kind: "error", who, file: rel, message: `couldn't save: ${e.message}` }); } setTimeout(() => s.close(), tmo); } }
        else if (n === (block & 0xffff)) ack(n); });
      if (!sendOack("tsize" in opts ? { tsize: opts.tsize } : {})) ack(0); arm();
    } else { tftpError(s, rinfo, 4, "Illegal TFTP operation"); s.close(); }
  });
}
function tftpStart(wc, o) {
  return new Promise((resolve) => {
    tftpStop(); tftp.wc = wc;
    const root = path.resolve(String(o.root || "")); if (!o.root || !fs.existsSync(root) || !fs.statSync(root).isDirectory()) return resolve({ ok: false, message: "Choose the TFTP folder first (the files to send, and where received files are kept)." });
    tftp.root = root; tftp.allowWrite = o.allowWrite !== false; tftp.port = +o.port || 69;
    const s = dgram.createSocket({ type: "udp4", reuseAddr: false });
    s.on("message", (m, r) => { try { const op = m.readUInt16BE(0); if (op === 1 || op === 2) tftpRequest(m, r); } catch (e) {} });
    s.once("error", (e) => { tftp.sock = null; resolve({ ok: false, message: e.code === "EADDRINUSE" ? `Port ${tftp.port} is already used by another program (another TFTP server?). Close it, or choose another port.` : e.code === "EACCES" ? `This computer didn't allow port ${tftp.port}. Run the app as administrator, or choose a port above 1024.` : e.message }); });
    s.bind(tftp.port, o.address && isIp(o.address) ? o.address : undefined, () => { tftp.sock = s; s.on("error", (e) => tlog({ kind: "error", message: e.message })); tlog({ kind: "server", message: `TFTP server started on port ${tftp.port}, folder ${root}` }); resolve({ ok: true, port: tftp.port, root, addresses: interfaces().map((i) => i.ip) }); });
  });
}
function tftpStop() { if (tftp.sock) { try { tftp.sock.close(); } catch (e) {} tftp.sock = null; tlog({ kind: "server", message: "TFTP server stopped" }); } return { ok: true }; }
function tftpFiles() { if (!tftp.root) return []; try { return fs.readdirSync(tftp.root, { withFileTypes: true }).filter((d) => d.isFile()).map((d) => { const st = fs.statSync(path.join(tftp.root, d.name)); return { name: d.name, size: st.size, at: st.mtimeMs }; }).sort((a, b) => b.at - a.at); } catch (e) { return []; } }

// ---------- Syslog server ----------
const syslog = { sock: null, wc: null, port: 514 };
const SEV = ["emerg", "alert", "crit", "err", "warning", "notice", "info", "debug"];
function syslogStart(wc, o) {
  return new Promise((resolve) => {
    syslogStop(); syslog.wc = wc; syslog.port = +o.port || 514;
    const s = dgram.createSocket("udp4");
    s.on("message", (m, r) => { const t = m.toString("utf8").replace(/[\r\n]+$/, ""); const pri = t.match(/^<(\d{1,3})>/); const p = pri ? +pri[1] : null;
      send(syslog.wc, "net:syslog", { at: Date.now(), from: r.address, facility: p == null ? null : p >> 3, severity: p == null ? null : SEV[p & 7], text: pri ? t.slice(pri[0].length) : t }); });
    s.once("error", (e) => { syslog.sock = null; resolve({ ok: false, message: e.code === "EADDRINUSE" ? `Port ${syslog.port} is already used by another program. Close it, or choose another port.` : e.code === "EACCES" ? `This computer didn't allow port ${syslog.port}. Run the app as administrator, or choose a port above 1024.` : e.message }); });
    s.bind(syslog.port, () => { syslog.sock = s; resolve({ ok: true, port: syslog.port, addresses: interfaces().map((i) => i.ip) }); });
  });
}
function syslogStop() { if (syslog.sock) { try { syslog.sock.close(); } catch (e) {} syslog.sock = null; } return { ok: true }; }

function register(isApp) {
  const okFrom = (e) => isApp(e.senderFrame ? e.senderFrame.url : e.sender.getURL());
  const h = (ch, fn) => ipcMain.handle(ch, async (e, ...a) => { if (!okFrom(e)) return { ok: false, message: "not allowed" }; try { return await fn(e.sender, ...a); } catch (err) { return { ok: false, message: err.message }; } });
  h("net:interfaces", () => interfaces());
  h("net:ping", (wc, id, o) => ping(wc, id, o || {}));
  h("net:trace", (wc, id, o) => trace(wc, id, o || {}));
  h("net:ports", (wc, id, o) => ports(wc, id, o || {}));
  h("net:scan", (wc, id, o) => scan(wc, id, o || {}));
  h("net:stop", (wc, id) => { const j = jobs.get(id); if (j) j.stop(); return { ok: true }; });
  h("net:tftpStart", (wc, o) => tftpStart(wc, o || {}));
  h("net:tftpStop", () => tftpStop());
  h("net:tftpStatus", () => ({ ok: true, running: !!tftp.sock, port: tftp.port, root: tftp.root, allowWrite: tftp.allowWrite, files: tftpFiles(), addresses: interfaces().map((i) => i.ip) }));
  h("net:tftpFiles", () => tftpFiles());
  h("net:pickFolder", async (wc) => { const w = BrowserWindow.fromWebContents(wc); const r = await dialog.showOpenDialog(w, { title: "Choose the TFTP folder", properties: ["openDirectory", "createDirectory"], defaultPath: tftp.root || app.getPath("documents") }); return r.canceled ? null : r.filePaths[0]; });
  h("net:syslogStart", (wc, o) => syslogStart(wc, o || {}));
  h("net:syslogStop", () => syslogStop());
  h("net:syslogStatus", () => ({ ok: true, running: !!syslog.sock, port: syslog.port }));
}
function closeFor(wc) { for (const [, j] of jobs) { try { j.stop(); } catch (e) {} } if (tftp.wc === wc) tftpStop(); if (syslog.wc === wc) syslogStop(); }

module.exports = { register, closeFor, _test: { parseArp, interfaces, parsePorts, pingTime, pingAlive, normMac, dnsName, tftpStart, tftpStop, syslogStart, syslogStop, tftp } };
