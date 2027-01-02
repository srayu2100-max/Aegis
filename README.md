# Aegis for Windows and Mac

Aegis was called Talio Secure Office until 26 December 2026. The repository is called DeskSpace since January 2027 (it was Aegis); the app, its installers and its window are still called Aegis.

Aegis (PDF, Quill, Sumbook, Stage, Courier, Blueprint, Netprint, OCRX,
Document Suitcase and Workspace) as a desktop app. Built with free, open-source tools only:
[Electron](https://www.electronjs.org/) and [electron-builder](https://www.electron.build/), on GitHub's free build machines.

## How it works

- `talio/` is a copy of the built Talio web application from
  [Talio-Enterprise-Suite](https://github.com/srayu2100-max/Talio-Enterprise-Suite) (`bundle.html` and the folders
  it loads). `talio/FROM.json` says which commit it came from.
- `main.js` opens it in the app's window. The office apps' files are served from inside the app, so they open
  without downloading them.
- After signing in, the app shows Aegis only, in its own launcher (Grid / Table, All / Installed / Updates) (Talio checks `window.talioDesktop`, given by `preload.js`).
- Signing in and the records are Talio's own, in your Supabase, the same as on talioenterprisesuite.cloud: the same
  Central administrator and staff accounts sign in, and the records are shared with the web version. An internet
  connection is needed.

## Get the installers

1. On GitHub: **Actions › Build installers › Run workflow**.
2. When the run is green, open it and download **talio-secure-office-windows** (the `.exe`) and
   **talio-secure-office-mac** (the `.dmg`, for Intel and Apple silicon Macs).

To also put the installers on a GitHub Release, type a release name such as `v1.0.1` in the **Release name** box
before pressing **Run workflow** (or push a tag of that name).

## The offline apps

Quill, Sumbook, Stage, PDF, Blueprint and Netprint also come as separate apps that work without
signing in or internet and save to the computer. See [offline/README.md](offline/README.md).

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
