// Builds the offline apps' downloads on Linux, Windows or Mac:
//   node offline/build.mjs [--apps word,grid] [--for win,mac-arm,mac-intel]        → dist-offline/
// Needs: npm ci. For Windows installers, NSISDIR (a folder of NSIS 3) and MAKENSIS (its makensis). For the Mac apps, RCODESIGN
// (rcodesign, github.com/indygreg/apple-platform-rs), which signs them "ad hoc": a Mac refuses an unsigned Apple silicon app.
// ELECTRON_ZIPS: a folder of Electron's own .zip files, when they are already downloaded.
import { packager } from "@electron/packager"; import { execFileSync } from "child_process"; import fs from "fs"; import path from "path"; import { fileURLToPath } from "url"; import { stage } from "./stage.mjs";
const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, "..", "dist-offline"), TMP = path.join(OUT, "tmp"), LIST = JSON.parse(fs.readFileSync(path.join(HERE, "apps.json"), "utf8"));
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1].split(",") : d; }, apps = arg("apps", LIST.apps.map(a => a.k)), want = arg("for", ["win", "mac-arm", "mac-intel"]);
const electronVersion = JSON.parse(fs.readFileSync(path.join(HERE, "../node_modules/electron/package.json"), "utf8")).version, run = (c, a, o = {}) => execFileSync(c, a, { stdio: ["ignore", "ignore", "inherit"], ...o });
const FOR = { win: ["win32", "x64"], "mac-arm": ["darwin", "arm64"], "mac-intel": ["darwin", "x64"] }, LANGS = ["en-US", "en-GB", "th", "fr", "zh-CN", "zh-TW", "vi", "ko", "ja"];
fs.mkdirSync(OUT, { recursive: true });
for (const k of apps) for (const w of want) {
  const dir = path.join(TMP, `${k}-${w}`), a = stage(k, path.join(dir, "src")), [platform, arch] = FOR[w];
  const [built] = await packager({ dir: path.join(dir, "src"), out: path.join(dir, "out"), name: a.name, platform, arch, electronVersion, overwrite: true, quiet: true, prune: false, asar: true, tmpdir: path.join(dir, "t"),
    ...(process.env.ELECTRON_ZIPS ? { electronZipDir: process.env.ELECTRON_ZIPS } : {}), appBundleId: a.id, appVersion: LIST.version, appCopyright: "Talio", icon: path.join(HERE, "icons", k + (platform === "win32" ? ".ico" : ".icns")),
    win32metadata: { CompanyName: "Talio", FileDescription: a.name, ProductName: a.name, InternalName: a.name }, appCategoryType: "public.app-category.productivity",
    extendInfo: { CFBundleDocumentTypes: [{ CFBundleTypeName: `${a.name} file`, CFBundleTypeRole: "Editor", LSHandlerRank: "Alternate", CFBundleTypeExtensions: a.ext }] } });
  for (const f of ["LICENSE-MIT", "LICENSE-APACHE", "NOTICE"]) { const p = a.craft && path.join(HERE, "../talio", a.craft, f); if (p && fs.existsSync(p)) fs.copyFileSync(p, path.join(built, `${a.name}-${f}.txt`)); }
  if (platform === "win32") {
    for (const f of fs.readdirSync(path.join(built, "locales"))) if (!LANGS.includes(f.replace(/\.pak$/, ""))) fs.rmSync(path.join(built, "locales", f));
    const nsi = path.join(dir, "app.nsi"), reg = (f) => a.ext.map(e => `  ${f} HKCU "Software\\Classes\\.${e}\\OpenWithProgids" "Aegis.${a.name}"`);
    fs.writeFileSync(nsi, [["NAME", a.name], ["EXE", `${a.name}.exe`], ["VERSION", LIST.version], ["SRC", built], ["OUT", path.join(OUT, `${a.name}-${LIST.version}-Windows-Setup.exe`)], ["ICON", path.join(HERE, "icons", `${k}.ico`)]].map(([n, v]) => `!define ${n} "${v}"`).join("\n")
      + `\n!macro OPENWITH\n${reg("WriteRegStr").map(l => `${l} ""`).join("\n")}\n!macroend\n!macro UNOPENWITH\n${reg("DeleteRegValue").join("\n")}\n!macroend\n!include "${path.join(HERE, "installer.nsi")}"\n`);
    run(process.env.MAKENSIS || "makensis", ["-V2", nsi]);
  } else {
    const app = path.join(built, `${a.name}.app`); run(process.env.RCODESIGN || "rcodesign", ["sign", app], { stdio: "ignore" });
    const zip = path.join(OUT, `${a.name}-${LIST.version}-Mac-${w === "mac-arm" ? "Apple-Silicon" : "Intel"}.zip`); fs.rmSync(zip, { force: true }); run("zip", ["-qry", zip, `${a.name}.app`], { cwd: built });
  }
  fs.rmSync(dir, { recursive: true, force: true }); console.log(`${a.name} ${w} ready`);
}
try { fs.rmdirSync(TMP); } catch (e) {} // left alone while another build is using it
