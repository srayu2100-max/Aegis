#!/usr/bin/env python3
"""Turns the open-source engine into Courier: python3 courier/prepare.py <folder of the engine at the commit in courier.json>

The engine's makers allow this (MIT or Apache-2.0) but keep their name and logos: a changed version needs a name of its own and
must not carry the logos (their TRADEMARKS.md). So after our own changes (courier.patch) every "MailCraft" a person can see becomes
"Courier" (not the hidden marks in its files, b"MailCraft ...", so mailboxes of either name open) and the logos are deleted. Copyright lines, licences and NOTICE stay as they are, and About says what Courier is based on.
Needs Pillow."""
import json, os, re, shutil, subprocess, sys
from PIL import Image, ImageDraw, ImageFont
HERE, SRC = os.path.dirname(os.path.abspath(__file__)), os.path.abspath(sys.argv[1]); C = json.load(open(f"{HERE}/courier.json"))
git = lambda *a: subprocess.run(["git", "-C", SRC, *a], check=True, capture_output=True, text=True).stdout.strip()
if git("rev-parse", "HEAD") != C["engine"]["commit"]: sys.exit("The engine is not at the commit in courier.json")
git("apply", "--whitespace=nowarn", f"{HERE}/courier.patch")
os.chdir(SRC)

shutil.rmtree("assets/trademarks")
OLD_ID, n = "io.github.billsecond.mailcraft", 0
for top in ("crates", "apps", "packaging/windows", "assets"):
    for d, dirs, files in os.walk(top):
        for f in files:
            p = os.path.join(d, f)
            if f.endswith((".rs", ".po", ".pot", ".manifest")):
                s = open(p, encoding="utf-8", newline="").read()
                t = "".join(l if "SPDX-FileCopyrightText" in l else re.sub(r'(?<!b")MailCraft', C["name"], l).replace(OLD_ID, C["id"]) for l in s.splitlines(True)).replace("@@MC@@", "MailCraft")
                if t != s: open(p, "w", encoding="utf-8", newline="").write(t); n += 1
            if OLD_ID in f: os.rename(p, os.path.join(d, f.replace(OLD_ID, C["id"])))
print(n, "files renamed")

def sub(f, a, b, count=1):
    s = open(f, encoding="utf-8").read(); s, k = re.subn(a, lambda m: b, s, flags=re.M)
    if k != count: sys.exit(f"{f}: {a} found {k} times, not {count}")
    open(f, "w", encoding="utf-8").write(s)
old = re.search(r'^version = "([^"]+)"', open("Cargo.toml").read(), re.M).group(1)
sub("Cargo.toml", rf'^version = "{re.escape(old)}"', f'version = "{C["version"]}"')
sub("Cargo.toml", r'^repository = .*', 'repository = "https://github.com/srayu2100-max/DeskSpace"')
lock = open("Cargo.lock").read(); lock, k = re.subn(rf'(name = "(?:mailcraft[^"]*|xtask)"\nversion = )"{re.escape(old)}"', rf'\1"{C["version"]}"', lock); open("Cargo.lock", "w").write(lock); print(k, "versions")
sub("apps/mailcraft/build.rs", r'"Courier contributors"', '"Talio"'); sub("apps/mailcraft/build.rs", r'"mailcraft\.exe"', '"Courier.exe"'); sub("apps/mailcraft/build.rs", r'"InternalName", "mailcraft"', '"InternalName", "Courier"')
sub("apps/mailcraft/build.rs", r'Copyright \(c\) the Courier authors\. MIT OR Apache-2\.0\.', "Talio. Based on MailCraft, copyright (c) the MailCraft authors, MIT OR Apache-2.0.")

# The icon, drawn like the other Aegis apps' (offline/icons/make.py).
F = next(p for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf", "C:/Windows/Fonts/arialbd.ttf") if os.path.exists(p))
S = 2048; box = (170, 170, S-170, S-170); im = Image.new("RGBA", (S, S), (0,)*4); ImageDraw.Draw(im).rounded_rectangle(box, 380, fill=(219, 39, 119, 255))
band = Image.new("RGBA", (S, S), (0,)*4); ImageDraw.Draw(band).rectangle((170, 1370, S-170, S-170), fill=(0, 0, 0, 46)); im = Image.alpha_composite(im, Image.composite(band, Image.new("RGBA", (S, S), (0,)*4), im.getchannel("A")))
d = ImageDraw.Draw(im); d.text((S/2, 850), "C", font=ImageFont.truetype(F, 900), fill="white", anchor="mm"); s = 230
while d.textlength("COURIER", font=ImageFont.truetype(F, s)) > 1300: s -= 6
d.text((S/2, 1610), "COURIER", font=ImageFont.truetype(F, s), fill="white", anchor="mm"); im = im.resize((1024, 1024), Image.LANCZOS)
I = "assets/app-icon"; im.save(f"{I}/mailcraft-1024.png"); im.resize((512, 512), Image.LANCZOS).save(f"{I}/mailcraft-macos-512.png"); im.save(f"{I}/mailcraft.icns"); im.save(f"{I}/mailcraft.ico", sizes=[(x, x) for x in (16, 24, 32, 48, 64, 128, 256)])
for d_, _, files in os.walk(f"{I}/hicolor"):
    for f in files:
        p = os.path.join(d_, f)
        if f.endswith(".png"): w = Image.open(p).size; im.resize(w, Image.LANCZOS).save(p)
print("ready")
