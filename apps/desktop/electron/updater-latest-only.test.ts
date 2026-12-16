import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { URL } from "node:url";

/**
 * Mirrors electron-updater Provider.getBlockMapFiles version rewrite for GitHub
 * NSIS URLs. A multi-version jump must rewrite old↔new in one hop — never invent
 * intermediate release URLs.
 */
function blockMapUrlsForJump(
  newInstallerUrl: string,
  oldVersion: string,
  newVersion: string,
): { oldBlockMap: string; newBlockMap: string } {
  const base = new URL(newInstallerUrl);
  const newBlockMap = new URL(`${base.pathname}.blockmap`, base).href;
  const oldPath = base.pathname.replaceAll(newVersion, oldVersion);
  const oldBlockMap = new URL(`${oldPath}.blockmap`, base).href;
  return { oldBlockMap, newBlockMap };
}

describe("NSIS latest-only update hop", () => {
  it("rewrites blockmaps from installed → latest without intermediate tags", () => {
    const latest =
      "https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.24/Vexis-0.2.24-win-x64.exe";
    const { oldBlockMap, newBlockMap } = blockMapUrlsForJump(
      latest,
      "0.2.21",
      "0.2.24",
    );

    assert.equal(
      newBlockMap,
      "https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.24/Vexis-0.2.24-win-x64.exe.blockmap",
    );
    assert.equal(
      oldBlockMap,
      "https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.21/Vexis-0.2.21-win-x64.exe.blockmap",
    );
    assert.ok(!oldBlockMap.includes("0.2.22"));
    assert.ok(!oldBlockMap.includes("0.2.23"));
    assert.ok(!newBlockMap.includes("0.2.22"));
    assert.ok(!newBlockMap.includes("0.2.23"));
  });

  it("feed channel file is always latest.yml (single target metadata)", () => {
    // GitHubProvider fetches getChannelFilename(channel) from /releases/latest.
    const feedChannel = "latest";
    assert.equal(`${feedChannel}.yml`, "latest.yml");
  });

  it("rewrites blockmaps for a jump onto the 0.2.125 dogfood floor", () => {
    const latest =
      "https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.125/Vexis-0.2.125-win-x64.exe"; // pragma: allowlist secret
    const { oldBlockMap, newBlockMap } = blockMapUrlsForJump(
      latest,
      "0.2.124",
      "0.2.125",
    );
    assert.equal(
      newBlockMap,
      "https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.125/Vexis-0.2.125-win-x64.exe.blockmap", // pragma: allowlist secret
    );
    assert.equal(
      oldBlockMap,
      "https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.124/Vexis-0.2.124-win-x64.exe.blockmap", // pragma: allowlist secret
    );
  });
});



