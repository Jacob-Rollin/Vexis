import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  peerProfileFromStack,
  popPeerProfileStack,
  pushPeerProfileStack,
  replacePeerProfileStack,
  type PeerProfileEntry,
} from "./peerProfileStack.ts";

const a: PeerProfileEntry = { id: "a", label: "Alice" };
const b: PeerProfileEntry = { id: "b", label: "Bob" };
const c: PeerProfileEntry = { id: "c", label: "Cara" };

describe("peerProfileStack", () => {
  it("replace starts a one-entry stack", () => {
    assert.deepEqual(replacePeerProfileStack(a), [a]);
    assert.deepEqual(replacePeerProfileStack(b), [b]);
  });

  it("push drills into another friend", () => {
    assert.deepEqual(pushPeerProfileStack([a], b), [a, b]);
    assert.deepEqual(pushPeerProfileStack([a, b], c), [a, b, c]);
  });

  it("push of the current peer is a no-op", () => {
    assert.deepEqual(pushPeerProfileStack([a, b], b), [a, b]);
  });

  it("pop returns to the previous profile", () => {
    assert.deepEqual(popPeerProfileStack([a, b, c]), [a, b]);
    assert.deepEqual(popPeerProfileStack([a, b]), [a]);
  });

  it("last pop exits the profile flow", () => {
    assert.deepEqual(popPeerProfileStack([a]), []);
    assert.deepEqual(popPeerProfileStack([]), []);
  });

  it("top entry is the visible profile", () => {
    assert.equal(peerProfileFromStack([]), null);
    assert.deepEqual(peerProfileFromStack([a]), a);
    assert.deepEqual(peerProfileFromStack([a, b]), b);
  });
});
