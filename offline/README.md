# The offline apps

Quill, Sumbook, Stage, PDF, Blueprint and Netprint, each as its own app with its own name, icon and
installer. No sign-in and no internet: the apps themselves can't make a connection at all (`main.js`).

**They work together** (since 1.2.0). A file made in one app opens in the right other one (Quill › PDF › Open in PDF, Protect,
Make it Smaller, Sign Myself), and the **Apps** menu starts any of them. An app that isn't installed is offered, and the
computer's own program opens the file meanwhile.

**Paperless and email.** Sign Myself works on the computer, in PDF. Get Signatures, Send to Approve and File in Paperless
put the PDF in **Documents › Aegis › Paperless**, show it, and open Talio in the browser, where the person chooses it.
Email shows the PDF and opens a new message in their mail program. Courier, AI, sending many emails at once and editing
together still need Talio online.

**Reading scans (OCRX)** is in PDF, with all its languages (`talio/ocr`), and works without internet.

Before 1.1.0 they were called WordCraft, GridCraft, DeckCraft, PdfCraft, DiagramCraft and NetCraft (`was` in
`apps.json`). The app ids, settings folders and file marks keep those names, so an update takes the old app's place.

Files are saved on the computer: in **Documents › Aegis**, in any folder the person chooses, or back where the file was
opened from.

**AutoSave** is on in every app (File › AutoSave turns it off, for all of them). About 10 seconds after a change, and when the
window is left or closed, the file itself is saved, for every document open in the window. A document that has no file yet
is kept inside the app and offered back after a crash. Before an app first writes over a file, the file as it was is kept
(File › Show Earlier Versions, the last 60). A Visio drawing made elsewhere is only written over after the person saves it.

| File | What it is |
|---|---|
| `apps.json` | The apps and their version. Raise `version` for a new release |
| `main.js`, `preload.js` | The app window, files, and unsaved-changes question |
| `src/` | Stand-ins for the Talio parts that need the internet |
| `editor/` | The editor screens, built from Talio-Enterprise-Suite by `build-editor.mjs`. Don't edit by hand |
| `engines/` | The apps' engines under their new names, with their licence files (which must stay), and the shared fonts and libraries. From `talio/` the offline apps use only `talio/ocr`, in PDF |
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
