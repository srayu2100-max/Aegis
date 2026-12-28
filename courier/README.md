# Courier

The email app of Aegis, for Mac (Apple silicon and Intel) and Windows: real email accounts, calendar, contacts and tasks, and saved
mail files. Unlike the apps in `offline/`, it uses the internet to send and receive; mail already on the computer opens without it.

- **Accounts:** Hostinger (found from the address), Gmail, Exchange servers and any IMAP/SMTP server; Microsoft 365 once Talio is
  registered (below).
- **Files:** Outlook `.pst` (with or without a password) and `.msg`, `.mbox`, `.eml`, `.ics` and `.vcf`. Use Open With, drop the file on the window,
  or File › Open & Export. A `.pst` is read and never changed; Courier can't make one.
- **Ours, beyond MailCraft:** the Texta tab, contact groups, repeating tasks, Action Shortcuts (Outlook's Quick Steps), saved text, emoji,
  new tables, search folders, Notes, mail merge, voting links, tasks given to
  others, Schedule View and calendar groups. What they keep is in the mailbox on this computer, not on a mail server.
- **Mail stays on the computer**, in `~/Library/Application Support/Courier` or `%APPDATA%\Courier`; passwords are in the system's keychain.

It is built from MailCraft (MIT or Apache-2.0) at the commit in `courier.json`. `courier.patch` has our changes (the above, opening .pst
files directly, no self-update); `prepare.py` gives it its own name and icon and removes the makers' logos, as their terms ask.

```
bash courier/engine.sh /tmp/engine      # needs Python with Pillow
bash courier/mac.sh /tmp/engine         # on a Mac, with Rust
```

**From the other Aegis apps:** File › Email as PDF in Quill, Sumbook, Stage, PDF, Blueprint and Netprint starts a message in Courier with
the PDF attached. Courier attaches a file handed to it only from their own folder (`Aegis Link/Email`), so a web link or another
program can't make it attach anything else.

Courier's files are on every release of the other apps (`offline-v…`). Raise `version` in `courier.json` with every change to Courier: Horizon Browser offers an update only when that number goes up, and `version.sh` stops a release without it. To release it by itself: raise `version` in `courier.json` on `main`, then publish a release named `courier-v` and that version.

## Sign in with Microsoft and Google

These buttons need registrations that belong to Talio. Until they are made, Gmail works with an app password. Put them in this
repository's settings, under Secrets and variables › Actions: variables `COURIER_MS_CLIENT_ID` and `COURIER_GOOGLE_CLIENT_ID`, and
secret `COURIER_GOOGLE_CLIENT_SECRET`.
