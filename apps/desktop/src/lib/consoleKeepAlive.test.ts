import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  keepAlivePaneIsActive,
  resolveKeepAlivePane,
  shellOverlayBlocksKeepAlive,
  visitKeepAlivePane,
} from "./consoleKeepAlive.ts";

describe("consoleKeepAlive", () => {
  it("resolves primary panes from nav + friends panel", () => {
    assert.equal(
      resolveKeepAlivePane({ nav: "home", friendsPanelOpen: false }),
      "home",
    );
    assert.equal(
      resolveKeepAlivePane({ nav: "library", friendsPanelOpen: false }),
      "library",
    );
    assert.equal(
      resolveKeepAlivePane({ nav: "store", friendsPanelOpen: false }),
      "store",
    );
    assert.equal(
      resolveKeepAlivePane({ nav: "account", friendsPanelOpen: false }),
      "account",
    );
    assert.equal(
      resolveKeepAlivePane({ nav: "friends", friendsPanelOpen: false }),
      "friends",
    );
    assert.equal(
      resolveKeepAlivePane({ nav: "home", friendsPanelOpen: true }),
      "friends",
    );
    assert.equal(
      resolveKeepAlivePane({ nav: "chat", friendsPanelOpen: false }),
      null,
    );
  });

  it("blocks keep-alive active state under overlays", () => {
    assert.equal(
      shellOverlayBlocksKeepAlive({
        selected: true,
        selectedStoreEntry: false,
        peerProfile: false,
        nav: "home",
      }),
      true,
    );
    assert.equal(
      shellOverlayBlocksKeepAlive({
        selected: false,
        selectedStoreEntry: false,
        peerProfile: false,
        nav: "home",
      }),
      false,
    );
    assert.equal(
      keepAlivePaneIsActive({
        paneId: "library",
        activePane: "library",
        overlayOpen: true,
      }),
      false,
    );
    assert.equal(
      keepAlivePaneIsActive({
        paneId: "library",
        activePane: "library",
        overlayOpen: false,
      }),
      true,
    );
  });

  it("visits panes lazily without churning Set identity", () => {
    const first = visitKeepAlivePane(new Set(["home"]), "library");
    assert.deepEqual([...first].sort(), ["home", "library"]);
    const same = visitKeepAlivePane(first, "library");
    assert.equal(same, first);
  });
});
