import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_METADATA_WORKER_ORIGIN,
  metadataWorkerOrigin,
} from "./game-metadata-origin.ts";

describe("metadataWorkerOrigin", () => {
  it("defaults to the live Vexis Worker when env unset", () => {
    const prevMeta = process.env.VEXIS_METADATA_WORKER_ORIGIN;
    const prevWorker = process.env.VEXIS_WORKER_ORIGIN;
    delete process.env.VEXIS_METADATA_WORKER_ORIGIN;
    delete process.env.VEXIS_WORKER_ORIGIN;
    try {
      assert.equal(metadataWorkerOrigin(), DEFAULT_METADATA_WORKER_ORIGIN);
      assert.equal(
        metadataWorkerOrigin(),
        "https://vexis.vexisos.workers.dev",
      );
    } finally {
      if (prevMeta === undefined) delete process.env.VEXIS_METADATA_WORKER_ORIGIN;
      else process.env.VEXIS_METADATA_WORKER_ORIGIN = prevMeta;
      if (prevWorker === undefined) delete process.env.VEXIS_WORKER_ORIGIN;
      else process.env.VEXIS_WORKER_ORIGIN = prevWorker;
    }
  });

  it("prefers VEXIS_METADATA_WORKER_ORIGIN override", () => {
    const prevMeta = process.env.VEXIS_METADATA_WORKER_ORIGIN;
    const prevWorker = process.env.VEXIS_WORKER_ORIGIN;
    process.env.VEXIS_METADATA_WORKER_ORIGIN = "https://example.test/";
    process.env.VEXIS_WORKER_ORIGIN = "https://ignored.test";
    try {
      assert.equal(metadataWorkerOrigin(), "https://example.test");
    } finally {
      if (prevMeta === undefined) delete process.env.VEXIS_METADATA_WORKER_ORIGIN;
      else process.env.VEXIS_METADATA_WORKER_ORIGIN = prevMeta;
      if (prevWorker === undefined) delete process.env.VEXIS_WORKER_ORIGIN;
      else process.env.VEXIS_WORKER_ORIGIN = prevWorker;
    }
  });
});
