/**
 * Embed the locked Vexis mark into the Windows .exe without Wine/rcedit.
 *
 * electron-builder's `signAndEditExecutable: false` (Linux CI) skips rcedit,
 * so Start Menu / desktop / taskbar would keep the default Electron icon.
 * resedit is pure JS and patches PE resources after pack.
 */
const fs = require("node:fs");
const path = require("node:path");
const ResEdit = require("resedit");

const LANG_EN_US = 1033;

/**
 * @param {import('electron-builder').AfterPackContext} context
 */
exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== "win32") return;

  const exeName = `${context.packager.appInfo.productFilename}.exe`;
  const exePath = path.join(context.appOutDir, exeName);
  const icoPath = path.join(context.packager.projectDir, "build", "icon.ico");

  if (!fs.existsSync(exePath)) {
    console.warn(`[after-pack] skip icon embed — missing ${exePath}`);
    return;
  }
  if (!fs.existsSync(icoPath)) {
    console.warn(`[after-pack] skip icon embed — missing ${icoPath}`);
    return;
  }

  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), {
    ignoreCert: true,
  });
  const res = ResEdit.NtExecutableResource.from(exe);
  const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));

  const iconEntries = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const targetId = iconEntries.length > 0 ? iconEntries[0].id : 1;

  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
    res.entries,
    targetId,
    LANG_EN_US,
    iconFile.icons.map((icon) => icon.data),
  );

  // Keep FileDescription / ProductName aligned with the brand (no Wine needed).
  const versionList = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  if (versionList.length > 0) {
    const version = versionList[0];
    const info = context.packager.appInfo;
    const versionParts = String(info.version)
      .split(/[.-]/)
      .map((p) => Number.parseInt(p, 10) || 0);
    while (versionParts.length < 4) versionParts.push(0);
    const [maj, min, pat, build] = versionParts;
    version.setFileVersion(maj, min, pat, build, LANG_EN_US);
    version.setProductVersion(maj, min, pat, build, LANG_EN_US);
    version.setStringValues(
      { lang: LANG_EN_US, codepage: 1200 },
      {
        FileDescription: info.productName || "Vexis",
        ProductName: info.productName || "Vexis",
        CompanyName: info.companyName || "Jacob Rollin",
        LegalCopyright: info.copyright || "Copyright © Jacob Rollin",
        OriginalFilename: exeName,
        InternalName: info.productFilename || "Vexis",
      },
    );
    version.outputToResourceEntries(res.entries);
  }

  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log(`[after-pack] embedded Vexis icon + version into ${exeName}`);
};
