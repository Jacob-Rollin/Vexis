import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  extractRomFromZip,
  isAllowedStoreDownloadUrl,
} from "./store-zip.ts";

function crc32(buf: Buffer): number {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    }
  }
  return ~c >>> 0;
}

/** Build a tiny STORE zip with one or more file entries. */
function buildZip(entries: { name: string; data: Buffer }[]): Buffer {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const raw = entry.data;
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8); // STORE
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(raw.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    const localFull = Buffer.concat([local, nameBuf, raw]);
    parts.push(localFull);

    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0, 8);
    cen.writeUInt16LE(0, 10);
    cen.writeUInt16LE(0, 12);
    cen.writeUInt16LE(0, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(raw.length, 20);
    cen.writeUInt32LE(raw.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt16LE(0, 30);
    cen.writeUInt16LE(0, 32);
    cen.writeUInt16LE(0, 34);
    cen.writeUInt16LE(0, 36);
    cen.writeUInt32LE(0, 38);
    cen.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([cen, nameBuf]));
    offset += localFull.length;
  }

  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...parts, centralBuf, end]);
}

describe("isAllowedStoreDownloadUrl", () => {
  it("allows Phase 1 hosts over https", () => {
    assert.equal(
      isAllowedStoreDownloadUrl(
        "https://github.com/pinobatch/thwaite-nes/releases/download/v0.04/thwaite.nes",
      ),
      true,
    );
    assert.equal(
      isAllowedStoreDownloadUrl(
        "https://shiru.untergrund.net/files/nes/lan_master.zip",
      ),
      true,
    );
    assert.equal(
      isAllowedStoreDownloadUrl(
        "https://apotrisstorage.blob.core.windows.net/binaries/Apotris-v4.2.0GBA.zip",
      ),
      true,
    );
    assert.equal(
      isAllowedStoreDownloadUrl(
        "https://raw.githubusercontent.com/retrobrews/gba-games/master/anguna.gba",
      ),
      true,
    );
  });

  it("rejects dump sites and http", () => {
    assert.equal(
      isAllowedStoreDownloadUrl("http://shiru.untergrund.net/files/nes/x.zip"),
      false,
    );
    assert.equal(
      isAllowedStoreDownloadUrl("https://example-rom-dump.test/mario.nes"),
      false,
    );
  });
});

describe("extractRomFromZip", () => {
  it("picks preferred nested path over tools ROMs", () => {
    const zip = buildZip([
      { name: "tools/Apotris-base.gba", data: Buffer.from("TOOLROM!!") },
      { name: "Apotris.gba", data: Buffer.from("REALAPOTRIS-ROM-BYTES") },
      { name: "patches/other.gba", data: Buffer.from("PATCHROM!") },
    ]);
    const hit = extractRomFromZip(zip, "Apotris.gba", "Apotris.gba");
    assert.equal(hit.entryName, "Apotris.gba");
    assert.equal(hit.data.toString("utf8"), "REALAPOTRIS-ROM-BYTES");
  });

  it("matches Lan_Master nested basename", () => {
    const zip = buildZip([
      {
        name: "lan_master/Lan_Master.nes",
        data: Buffer.from("LANMASTER-NES-ROM"),
      },
      { name: "lan_master/notes.txt", data: Buffer.from("notes") },
    ]);
    const hit = extractRomFromZip(
      zip,
      "lan_master/Lan_Master.nes",
      "Lan_Master.nes",
    );
    assert.equal(hit.entryName, "lan_master/Lan_Master.nes");
    assert.equal(hit.data.toString("utf8"), "LANMASTER-NES-ROM");
  });
});
