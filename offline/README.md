# The offline apps

Quill, Sumbook, Stage, PDF, Blueprint and Netprint, each as its own app with its own name, icon and
installer. No sign-in and no internet are needed. The apps' own pages can't make a connection at all; only the Talio window
can, and only to Talio (`main.js`).

**They work together** (since 1.2.0). A file made in one app opens in the right other one (Quill › PDF › Open in PDF, Protect,
Make it Smaller, Sign Myself), and the **Apps** menu starts any of them. An app that isn't installed is offered, and the
computer's own program opens the file meanwhile.

**Paperless and email.** Sign Myself works on the computer, in PDF. Get Signatures, Send to Approve, File in Paperless, My
Requests, Email as PDF and Sumbook's Send Emails open **Talio in a window of its own**: the person signs in there as always,
and the document is already in place (`talio-preload.js`; Talio-Enterprise-Suite `src/aegis/Link.tsx`). They check and press
send themselves. When Talio can't take it (no internet, an older Talio), the person saves the PDF where they choose
and the browser opens. File › Email as PDF can also use Courier, when it is installed: it starts a message with the PDF attached. The window names itself `AegisApps/<version>`, which Talio's "only in Horizon Browser" rule lets in
(`app/gate.js`). AI and editing together are still in Talio only.

**Reading scans (OCRX)** is in PDF, with all its languages (`talio/ocr`), and works without internet.

Before 1.1.0 they were called WordCraft, GridCraft, DeckCraft, PdfCraft, DiagramCraft and NetCraft (`was` in
`apps.json`). The app ids, settings folders and file marks keep those names, so an update takes the old app's place.

Files are saved on the computer, in the folder the person chooses in the computer's own Save window: every new file, every PDF and every
export asks. Save on a file that has a place goes back there. (Before 1.3.2, PDFs and new files went to Documents › Aegis without asking; what
is there stays, and File › Show the Older Aegis Folder opens it.)

**AutoSave** is on in every app (File › AutoSave turns it off, for all of them). About 10 seconds after a change, and when the
window is left or closed, the file itself is saved, for every document open in the window. A document that has no file yet
is kept inside the app and offered back after a crash. Before an app first writes over a file, the file as it was is kept
(File › Show Earlier Versions, the last 60). A Visio drawing made elsewhere is only written over after the person saves it.

**One sign-in.** The first app that needs Talio holds the Talio window; the others hand it their documents through the folder they
share (`Aegis Link`). Closing that window hides it, so the sign-in lasts by Talio's own rules (20 minutes without use, 8 hours), until
Paperless › Sign Out of Talio, or until the app that holds it closes. The Paperless menu says who is signed in. Only that name is
written to the disk.

**Quill Tools** (the button at the bottom right, or the Tools menu; `src/Quill.tsx`, tested by `node --experimental-strip-types
offline/test-quill.mjs`):
- *Build from Questions*: `{{Client name}}`, `{{Price: money USD}}`, `{{Price in words}}`, `[[If Deposit]] … [[Otherwise]] … [[End]]`.
  The answers make a finished document in a new window.
- *Check Details*: amounts, words and figures, dates, names, table totals and references that don't agree.
- *Two Languages*: two documents paragraph beside paragraph, with what is missing or has other numbers coloured. It doesn't translate.
- *Paragraph History*: each paragraph at each save on this computer (`Paragraph history` in Quill's settings folder, text only, the last
  400 saves), and one paragraph put back.

**Sumbook Tools** (the button at the bottom right, or the Tools menu; `src/Sumbook.tsx`, tested by `node --experimental-strip-types
offline/test-sumbook.mjs`):
- *Why Is This Number?*: what the chosen cell's formula does in plain words, the cells its amount is made of with their shares, and the
  same followed down to the first cells. For an error: the cell where it starts, and why (`src/why.ts`, `src/formula.ts`). Shares are shown
  only when they add up to the cell. Tables written as `Table1[Price]`, spills and arrays aren't put into words yet.
- *Rules to Keep*: what must stay true (two amounts the same, at least, at most, filled in, nothing twice, stays as it is). Kept in the
  workbook as ordinary formulas on a hidden sheet, `Sumbook Rules` (`src/rules.ts`), and looked at after each change.
- *Try in a Draft*: a copy in a new window; then every cell that differs, with the ones changed on both sides marked, and the chosen ones
  brought in (`src/draft.ts`). The draft must be open in a window. What the workbook held when the draft was made is kept in the app. Rows
  added or taken out are found; colours, widths, charts and pictures don't come in. `aegis:awake` keeps a window that is behind another one
  answering meanwhile.
- *Receipts to Rows*: many photos, scans and PDFs read on the computer by the OCRX reader, looked at by a person, then put in as rows
  (`src/receipt.ts`). `stage.mjs` gives Sumbook the readers for the languages it offers: about 85 MB.

**Stage Tools** (the button at the bottom right, or the Tools menu; `src/Stage.tsx`, tested by `node --experimental-strip-types
offline/test-stage.mjs`):
- *Who Sees What*: who each slide is for, and single objects on it; a version for one audience opens in a new window. Slides, pictures and
  notes that are left out aren't in the new file at all (`src/deck.ts`, `makeVersion`). Slides keep this in a hidden box called
  `Stage versions`; objects in their name, as `Price [for: Board]`. Versions carry neither.
- *Languages*: each text in several languages in the same box, written by a person or brought in from a list (.xlsx) a translator filled
  in. It doesn't translate. A text changed since is shown as not translated. Text in charts and pictures isn't covered.
- *Talk Time*: the time of a talk from its speaker notes, then from rehearsals with a clock (`src/talk.ts`). Rehearsals stay on this computer.
- *Small Text*: text smaller than the last row can read, from the size of the picture and the distance (16 minutes of arc, ISO 9241-303).

**Blueprint Tools** (the button at the bottom right, or the Tools menu; `src/Blueprint.tsx`, tested by `node --experimental-strip-types
offline/test-blueprint.mjs`):
- *Run the Process*: many cases go through the steps and lines of the page, wait for a free person and are timed (`src/process.ts`): where
  work gets stuck, how busy everybody is, what would help most, and one day to watch. Steps in a lane share its people. Times, people and
  chances are shape data (`Time (min)`, `People`, `Who`, `Chance: Yes`, `New case every (min)`), so Visio shows them too.
- *Compare Versions*: this drawing against another file or the saved one, on the drawing itself (`src/compare.ts`).
- *Floor Plan in 3D*: the Floor Plan shapes stood up, with openings for doors and windows, to look at or walk through (`src/plan3d.ts`,
  `src/view3d.ts`; WebGL, no library). 50 px is a metre until the person says otherwise. `Height (m)` sets the height of a plain shape.

**Netprint Tools** (the button at the bottom right, or the Tools menu; `src/Netprint.tsx`, tested by `node --experimental-strip-types
offline/test-netprint.mjs <Talio source>` and `node offline/test-netlook.mjs`):
- *What If It Fails?*: every device switched off and every cable cut, one at a time (and two at once), in Netprint's own simulation: who
  would notice (`src/failure.ts`). For a cable, whether a second one beside it would help.
- *Change Plan*: the steps from the drawing of how it is now to this one, with commands, how to undo each, and who is cut off meanwhile
  according to the simulation (`src/netplan.ts`). Saved as a Word document. Nothing is sent to any device.
- *Compare with the Real Network*: the computer's own network beside the drawing (`netlook.js`, `src/real.ts`). One ping to each address,
  the computer's own list of neighbours, their names, and the makers of their network cards (`net-makers.txt`). No ports are tried. `main.js`
  asks before every look, and only looks at a private network this computer is on, 1,022 addresses at most. And a switch's
  `show lldp neighbors` or `show cdp neighbors`, pasted in, beside its cables in the drawing.

**Fonts.** Quill and Stage use the fonts of the computer: a document's own fonts load before it opens, the others follow for the
font list (`src/fonts.ts`). Lao is built in and Thai comes with the apps. Sumbook's engine can't take fonts yet: it shows every
cell in its own font and keeps the font's name in the file.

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
