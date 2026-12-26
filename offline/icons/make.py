# Draws the offline apps' icons: python3 offline/icons/make.py   (needs Pillow)
import json, os
from PIL import Image, ImageDraw, ImageFont
H = os.path.dirname(os.path.abspath(__file__))
F = next(p for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf") if os.path.exists(p))
for a in json.load(open(os.path.join(H, "..", "apps.json")))["apps"]:
    S = 2048; im = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = tuple(int(a["colour"][i:i+2], 16) for i in (1, 3, 5))
    d.rounded_rectangle((170, 170, S-170, S-170), 380, fill=c + (255,))
    fold = Image.new("RGBA", (S, S), (0, 0, 0, 0)); ImageDraw.Draw(fold).rounded_rectangle((170, 1370, S-170, S-170), 380, fill=(0, 0, 0, 46)); ImageDraw.Draw(fold).rectangle((170, 1370, S-170, 1500), fill=(0, 0, 0, 46))
    fold = Image.composite(fold, Image.new("RGBA", (S, S), (0, 0, 0, 0)), im.getchannel("A"))  # the darker band stays inside the tile
    im = Image.alpha_composite(im, fold); d = ImageDraw.Draw(im)
    d.text((S/2, 850), a["letter"], font=ImageFont.truetype(F, 900 if len(a["letter"]) == 1 else 720), fill="white", anchor="mm")
    n = a["name"].replace("Craft", "").upper(); s = 230
    while d.textlength(n, font=ImageFont.truetype(F, s)) > 1300: s -= 6
    d.text((S/2, 1610), n, font=ImageFont.truetype(F, s), fill="white", anchor="mm")
    im = im.resize((1024, 1024), Image.LANCZOS); p = os.path.join(H, a["k"]); im.save(p + ".png"); im.save(p + ".icns"); im.save(p + ".ico", sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
