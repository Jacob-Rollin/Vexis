import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isConvexCompatSoftFail } from "./rendererSoftFail.ts";

describe("isConvexCompatSoftFail", () => {
  it("matches Convex missing-function / validation errors", () => {
    assert.equal(
      isConvexCompatSoftFail(
        new Error("Could not find public function for 'userGames:upsert'"),
      ),
      true,
    );
    assert.equal(
      isConvexCompatSoftFail(
        new Error("ArgumentValidationError: Value does not match"),
      ),
      true,
    );
    assert.equal(
      isConvexCompatSoftFail("ReturnsValidationError: Object contains extra field"),
      true,
    );
    assert.equal(isConvexCompatSoftFail(new Error("Not authenticated")), true);
  });

  it("does not swallow unrelated errors", () => {
    assert.equal(isConvexCompatSoftFail(new Error("Out of memory")), false);
    assert.equal(isConvexCompatSoftFail(null), false);
    assert.equal(isConvexCompatSoftFail("random"), false);
    assert.equal(
      isConvexCompatSoftFail(new Error("Cannot read properties of undefined")),
      false,
    );
  });
});
