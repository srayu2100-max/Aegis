# Talio Secure Office for Windows and Mac

Talio Secure Office (PdfCraft, WordCraft, GridCraft, DeckCraft, MailCraft, DiagramCraft, NetCraft, NetConfig, OCRX,
Document Suitcase and Workspace) as a desktop app. Built with free, open-source tools only:
[Electron](https://www.electronjs.org/) and [electron-builder](https://www.electron.build/), on GitHub's free build machines.

## How it works

- `talio/` is a copy of the built Talio web application from
  [Talio-Enterprise-Suite](https://github.com/srayu2100-max/Talio-Enterprise-Suite) (`bundle.html` and the folders
  it loads). `talio/FROM.json` says which commit it came from.
- `main.js` opens it in the app's window. The office apps' files are served from inside the app, so they open
  without downloading them.
- After signing in, the app shows Secure Office only, in its own launcher (Grid / Table, All / Installed / Updates) (Talio checks `window.talioDesktop`, given by `preload.js`).
- NetConfig's network tools run from this computer (`nettools.js`, Node's own modules and the computer's own `ping`,
  `tracert`/`traceroute` and `arp`): Ping, Traceroute, Port Scanner, IP Scanner (every device on the network with its
  MAC, name, maker, ping time and open ports, like LanScan), a TFTP server (send firmware, receive config backups, like
  Tftpd64, with an optional allow-list of the devices that may use it) and a Syslog server, and Tftpd64's DHCP (off until started), DNS and SNTP servers. Check it with
  `node scripts/test-nettools.cjs` and `node scripts/test-services.cjs`.
- NetConfig's SSH and Telnet sessions connect for real inside its terminal (`terminal.js`, with the open-source
  [ssh2](https://github.com/mscdex/ssh2) library). The first SSH key a device shows is kept; a changed key is refused
  until you press **Trust the new key**. A session can go through a **jump host** (like `ssh -J`), and can turn
  **old SSH methods** (for older switches and routers) off. Check it with `node scripts/test-terminal.cjs`.
- Signing in and the records are Talio's own, in your Supabase, the same as on talioenterprisesuite.cloud: the same
  Central administrator and staff accounts sign in, and the records are shared with the web version. An internet
  connection is needed.

## Get the installers

1. On GitHub: **Actions › Build installers › Run workflow**.
2. When the run is green, open it and download **talio-secure-office-windows** (the `.exe`) and
   **talio-secure-office-mac** (the `.dmg`, for Intel and Apple silicon Macs).

To also put the installers on a GitHub Release, type a release name such as `v1.0.1` in the **Release name** box
before pressing **Run workflow** (or push a tag of that name).

## The installers are not signed

Signing certificates cost money, so the installers are not signed. Each computer warns once:

- **Windows**: "Windows protected your PC" → **More info** → **Run anyway**.
- **Mac**: open the app once (it is refused), then **System Settings › Privacy & Security** → **Open Anyway**.

## Update the Talio copy

```
node scripts/copy-talio.mjs ../Talio-Enterprise-Suite
```

Commit the new `talio/`, raise `version` in `package.json`, and build again.

## Run it from the source

```
npm install
npm start
```

## Talio Terminal (add-on)

`terminal-app/` is Talio Terminal, the serial terminal for USB console cables, as its own app for Windows and Mac. It
shows `talio/netconfig/terminal.html` (so `copy-talio.mjs` refreshes it too), works offline and asks which port to use.

1. On GitHub: **Actions › Build Talio Terminal › Run workflow**.
2. When the run is green, the installers are on the release **terminal-latest**: `Talio-Terminal-Setup.exe` (Windows)
   and `Talio-Terminal.dmg` (Mac). Talio's NetConfig › **Install terminal** links to them. That release is not marked
   Latest, so the Secure Office download is not changed. They are not signed, so each computer warns once, as above.

Run it from the source: `cd terminal-app && npm install && npm start`.
