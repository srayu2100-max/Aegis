# Talio Secure Office for Windows and Mac

Talio Secure Office (PdfCraft, WordCraft, GridCraft, DeckCraft, MailCraft, DiagramCraft, NetCraft, NetConfig, OCRX,
Document Suitcase and Workspace) as a desktop app that works offline. Built with free, open-source tools only:
[Electron](https://www.electronjs.org/) and [electron-builder](https://www.electron.build/), on GitHub's free build machines.

## How it works

- `talio/` is a copy of the built Talio web application from
  [Talio-Enterprise-Suite](https://github.com/srayu2100-max/Talio-Enterprise-Suite) (`bundle.html` and the folders
  it loads). `talio/FROM.json` says which commit it came from.
- `main.js` opens it in the app's window. The files are served from inside the app, so nothing goes over the network.
- `host.js` keeps Talio's records on this computer (the app's own storage), in place of Supabase. Nothing is sent to
  Supabase or Cloudflare. Each computer has its own records: they are not shared between computers.
- The first time, open **Central administration** on the sign-in page and create the first Central administrator.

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
