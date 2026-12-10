import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

/**
 * Guard v0.2.60 Home featured banner box geometry on the <img> --photo layer.
 * Regression: `inset: unset` AFTER top/right/left cleared those edges so the
 * hero sat at static left:0 with width calc(100%-22%) → charcoal gap on the
 * right (MK64 dogfood). Edges must be declared after any inset clear.
 */
describe("home banner --photo geometry (v0.2.60)", () => {
  const cssPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../index.css",
  );
  const css = fs.readFileSync(cssPath, "utf8");
  const match = /\.home-console-art--photo\s*\{([^}]+)\}/m.exec(css);
  assert.ok(match, "expected .home-console-art--photo rule in index.css");
  const body = match[1] ?? "";

  it("keeps v0.2.60 box metrics", () => {
    assert.match(body, /left:\s*22%/);
    assert.match(body, /right:\s*0/);
    assert.match(body, /top:\s*0/);
    assert.match(body, /height:\s*min\(\s*78%\s*,\s*38rem\s*\)/);
    assert.match(body, /object-position:\s*center\s+22%/);
    assert.match(body, /width:\s*calc\(\s*100%\s*-\s*22%\s*\)/);
    assert.match(body, /transparent 0%,\s*#000 28%/);
  });

  it("does not clear positioned edges with a trailing inset unset", () => {
    const insetIdx = body.search(/inset\s*:/);
    if (insetIdx < 0) return; // no inset — longhands alone are fine
    const afterInset = body.slice(insetIdx);
    assert.match(
      afterInset,
      /inset\s*:\s*[^;]+;\s*[\s\S]*left\s*:\s*22%/,
      "left:22% must come after any inset so edges stick",
    );
    assert.doesNotMatch(
      body,
      /left:\s*22%[\s\S]*inset:\s*unset/,
      "inset:unset must not follow left:22% (clears the box)",
    );
  });
});
