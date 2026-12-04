import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  hasTidbConfig,
  readTidbConfig,
  tidbConnectionUrl,
} from "./tidbConfig.ts";

describe("tidbConfig", () => {
  it("requires host user password database", () => {
    assert.equal(hasTidbConfig({}), false);
    assert.equal(
      hasTidbConfig({
        TIDB_HOST: "gateway.example",
        TIDB_USER: "u",
        TIDB_PASSWORD: "p",
      }),
      false,
    );
    assert.equal(
      hasTidbConfig({
        TIDB_HOST: "gateway.example",
        TIDB_USER: "u",
        TIDB_PASSWORD: "p",
        TIDB_DATABASE: "vexis",
      }),
      true,
    );
  });

  it("defaults port to 4000 and builds mysql url", () => {
    const cfg = readTidbConfig({
      TIDB_HOST: "gateway.example",
      TIDB_USER: "u@x",
      TIDB_PASSWORD: "p/w",
      TIDB_DATABASE: "vexis",
    });
    assert.ok(cfg);
    assert.equal(cfg.port, 4000);
    const url = tidbConnectionUrl(cfg);
    assert.ok(url.startsWith("mysql://"));
    assert.ok(url.includes("gateway.example"));
    assert.ok(url.includes(encodeURIComponent("u@x")));
    assert.ok(url.includes(encodeURIComponent("p/w")));
  });

  it("honors TIDB_PORT when valid", () => {
    const cfg = readTidbConfig({
      TIDB_HOST: "h",
      TIDB_PORT: "4000",
      TIDB_USER: "u",
      TIDB_PASSWORD: "p",
      TIDB_DATABASE: "db",
    });
    assert.equal(cfg?.port, 4000);
  });
});
