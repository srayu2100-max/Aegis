# The offline apps

Quill, Sumbook, Stage, PDF, Blueprint and Netprint, each as its own app with its own name, icon and
installer. No sign-in and no internet: the apps can't make a connection at all (`main.js`). OCRX, Courier, Paperless,
email, AI and editing together are not in them.

Before 1.1.0 they were called WordCraft, GridCraft, DeckCraft, PdfCraft, DiagramCraft and NetCraft (`was` in
`apps.json`). The app ids, settings folders and file marks keep those names, so an update takes the old app's place.

Files are saved on the computer, in **Documents › Aegis**, in a folder the person chooses, or back where the file was
opened from. Unsaved work is kept inside the app every 2 minutes and offered back after a crash (Word, Excel and
PowerPoint files).

| File | What it is |
|---|---|
| `apps.json` | The apps and their version. Raise `version` for a new release |
| `main.js`, `preload.js` | The app window, files, and unsaved-changes question |
| `src/` | Stand-ins for the Talio parts that need the internet |
| `editor/` | The editor screens, built from Talio-Enterprise-Suite by `build-editor.mjs`. Don't edit by hand |
| `engines/` | The apps' engines under their new names, with their licence files (which must stay), and the shared fonts and libraries. The offline apps use nothing from `talio/` |
| `icons/` | The icons (`make.py` draws them) |
| `build.mjs`, `installer.nsi` | Make the downloads, into `dist-offline/` |

```
npm ci
node offline/build-editor.mjs ../Talio-Enterprise-Suite   # after Talio's editors change (npm ci there first)
node offline/build.mjs                                    # its first lines say which tools it needs
```

To release: raise `version` in `apps.json` on `main`, then publish a release named `offline-v` and that version. GitHub
makes the files, tries them on a Mac and on Windows and puts them on the release (`.github/workflows/apps.yml`).

To try one app from the source: `node offline/stage.mjs word /tmp/word && npx electron /tmp/word`.

The apps are not signed with a paid certificate, so each computer warns the first time (see the main README).
