import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  medalsCatalogSnapshotUrl,
  snapshotEntryToCatalog,
} from "./catalogSnapshot.ts";

describe("medalsCatalogSnapshotUrl", () => {
  it("points at /api/medals-catalog on the default Worker origin", () => {
    const url = medalsCatalogSnapshotUrl();
    assert.ok(url.includes("/api/medals-catalog"));
  });
});

describe("snapshotEntryToCatalog", () => {
  it("maps a D1 snapshot row", () => {
    const entry = snapshotEntryToCatalog({
      id: "sys_first_boot",
      unlock_type: "system",
      title: "First Light",
      description: "Boot",
      tier: "standard",
      vx_value: 15,
      icon_name: "boot",
      is_secret: false,
    });
    assert.equal(entry?.id, "sys_first_boot");
    assert.equal(entry?.vx_value, 15);
    assert.equal(entry?.unlock_type, "system");
  });
});
