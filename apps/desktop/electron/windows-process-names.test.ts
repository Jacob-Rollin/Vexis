import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  processTitlePairsFromMetrics,
  titleForMetricType,
  WINDOWS_MAIN_PROCESS_TITLE,
} from "./windows-process-names.ts";

describe("titleForMetricType", () => {
  it("keeps main/browser as the product title", () => {
    assert.equal(titleForMetricType("Browser"), WINDOWS_MAIN_PROCESS_TITLE);
    assert.equal(WINDOWS_MAIN_PROCESS_TITLE, "Vexis"); // pragma: allowlist secret
  });

  it("labels GPU / Renderer / Utility helpers", () => {
    assert.equal(titleForMetricType("GPU"), "GPU");
    assert.equal(titleForMetricType("Tab"), "Renderer");
    assert.equal(titleForMetricType("Utility"), "Utility");
  });

  it("ignores unrelated metric types", () => {
    assert.equal(titleForMetricType("Pepper Plugin"), null);
    assert.equal(titleForMetricType("Unknown"), null);
    assert.equal(titleForMetricType(""), null);
  });
});

describe("processTitlePairsFromMetrics", () => {
  it("maps known types and drops invalid pids", () => {
    const pairs = processTitlePairsFromMetrics([
      { pid: 10, type: "Browser" },
      { pid: 11, type: "GPU" },
      { pid: 12, type: "Tab" },
      { pid: 13, type: "Utility" },
      { pid: 0, type: "GPU" },
      { pid: 14, type: "Unknown" },
    ]);
    assert.deepEqual(pairs, [
      { pid: 10, title: "Vexis" }, // pragma: allowlist secret
      { pid: 11, title: "GPU" },
      { pid: 12, title: "Renderer" },
      { pid: 13, title: "Utility" },
    ]);
  });
});
