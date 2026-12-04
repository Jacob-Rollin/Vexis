import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import {
  candidateRetroArchPaths,
  parseSteamLibraryFolders,
} from "./detect-emulator.ts";

describe("parseSteamLibraryFolders", () => {
  it("extracts path entries from libraryfolders.vdf", () => {
    const vdf = `"libraryfolders"
{
	"0"
	{
		"path"		"C:\\\\Program Files (x86)\\\\Steam"
		"label"		""
	}
	"1"
	{
		"path"		"D:\\\\SteamLibrary"
	}
}
`;
    const roots = parseSteamLibraryFolders(vdf);
    assert.ok(
      roots.some((r) => /Program Files \(x86\)[\\/]Steam$/i.test(r)),
    );
    assert.ok(roots.some((r) => /D:[\\/]SteamLibrary$/i.test(r)));
  });

  it("dedupes case-insensitively", () => {
    const roots = parseSteamLibraryFolders(
      `"path" "D:\\\\SteamLibrary"\n"path" "d:\\\\steamlibrary"`,
    );
    assert.equal(roots.length, 1);
  });
});

describe("candidateRetroArchPaths", () => {
  it("includes official Win64 portable + Program Files layouts", () => {
    const home = "C:\\Users\\Jacob";
    const env = {
      LOCALAPPDATA: path.join(home, "AppData", "Local"),
      APPDATA: path.join(home, "AppData", "Roaming"),
      ProgramFiles: "C:\\Program Files",
      ProgramW6432: "C:\\Program Files",
      "ProgramFiles(x86)": "C:\\Program Files (x86)",
      ProgramData: "C:\\ProgramData",
      PATH: "C:\\tools\\bin",
    };
    const candidates = candidateRetroArchPaths(env, home, {
      pathDelimiter: ";",
    });
    const lower = candidates.map((c) => c.toLowerCase());

    assert.ok(
      lower.some((c) =>
        c.endsWith(
          path
            .join("C:\\Program Files", "RetroArch-Win64", "retroarch.exe")
            .toLowerCase(),
        ),
      ),
      "Program Files\\RetroArch-Win64",
    );
    assert.ok(
      lower.some((c) =>
        c.endsWith(
          path
            .join(home, "Downloads", "RetroArch-Win64", "retroarch.exe")
            .toLowerCase(),
        ),
      ),
      "Downloads\\RetroArch-Win64",
    );
    assert.ok(
      lower.some((c) =>
        c.endsWith(
          path
            .join(home, "scoop", "apps", "retroarch", "current", "retroarch.exe")
            .toLowerCase(),
        ),
      ),
      "Scoop current",
    );
    assert.ok(
      lower.some((c) =>
        c.endsWith(path.join("C:\\tools\\bin", "retroarch.exe").toLowerCase()),
      ),
      "PATH segment",
    );
    assert.ok(
      lower.some((c) =>
        c.includes(
          path
            .join("steamapps", "common", "RetroArch", "retroarch.exe")
            .toLowerCase(),
        ),
      ),
      "Steam common",
    );
  });
});
