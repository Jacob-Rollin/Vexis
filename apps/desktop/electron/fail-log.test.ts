import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { redactFailLogText } from "./fail-log-redact.ts";

describe("redactFailLogText", () => {
  it("redacts bearer / api key / password style secrets", () => {
    const out = redactFailLogText(
      'Authorization: Bearer abc.def.ghi password=supersecret api_key: "deadbeefdeadbeefdeadbeefdeadbeef"',
    );
    assert.ok(!out.includes("supersecret"));
    assert.ok(!out.includes("abc.def.ghi"));
    assert.ok(!out.includes("deadbeefdeadbeefdeadbeefdeadbeef"));
    assert.match(out, /\[redacted\]/i);
  });

  it("redacts JWT-looking tokens", () => {
    const jwt =
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturehere";
    const out = redactFailLogText(`token ${jwt}`);
    assert.ok(out.includes("[jwt-redacted]"));
    assert.ok(!out.includes("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9"));
  });

  it("caps length", () => {
    const out = redactFailLogText("x".repeat(20_000));
    assert.ok(out.length <= 8_000);
  });
});
