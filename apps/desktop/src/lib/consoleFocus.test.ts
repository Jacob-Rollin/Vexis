import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  attributeMutationAffectsConsoleFocus,
  mutationsAffectConsoleFocus,
} from "./consoleFocus.ts";

type FakeRecord = {
  type: MutationRecordType;
  addedNodes: Node[];
  removedNodes: Node[];
  attributeName?: string | null;
  target?: Node;
};

function el(tag: string, attrs: Record<string, string> = {}, kids: Node[] = []): HTMLElement {
  // Minimal Element-like node for Node strip-types tests (no jsdom).
  const node = {
    nodeType: 1,
    nodeName: tag.toUpperCase(),
    tagName: tag.toUpperCase(),
    attrs,
    children: kids,
    hasAttribute(name: string) {
      return Object.prototype.hasOwnProperty.call(this.attrs, name);
    },
    getAttribute(name: string) {
      return this.attrs[name] ?? null;
    },
    querySelector(sel: string) {
      if (sel !== "[data-console-focus]") return null;
      const stack = [...this.children];
      while (stack.length) {
        const cur = stack.shift() as typeof node;
        if (cur?.hasAttribute?.("data-console-focus")) return cur;
        if (Array.isArray(cur?.children)) stack.push(...cur.children);
      }
      return null;
    },
  };
  return node as unknown as HTMLElement;
}

function record(partial: Partial<FakeRecord> & { type: MutationRecordType }): MutationRecord {
  return {
    type: partial.type,
    addedNodes: (partial.addedNodes ?? []) as unknown as NodeList,
    removedNodes: (partial.removedNodes ?? []) as unknown as NodeList,
    attributeName: partial.attributeName ?? null,
    attributeNamespace: null,
    nextSibling: null,
    previousSibling: null,
    oldValue: null,
    target: partial.target ?? el("div"),
  } as MutationRecord;
}

describe("mutationsAffectConsoleFocus", () => {
  it("ignores cover img mounts inside an already-focusable card", () => {
    const img = el("img");
    const blur = el("span");
    const records = [
      record({ type: "childList", addedNodes: [img, blur] }),
    ];
    assert.equal(mutationsAffectConsoleFocus(records), false);
  });

  it("flags adding a new data-console-focus control", () => {
    const btn = el("button", { "data-console-focus": "library-card-1" });
    const records = [record({ type: "childList", addedNodes: [btn] })];
    assert.equal(mutationsAffectConsoleFocus(records), true);
  });

  it("flags wrapping a focusable control in a new parent", () => {
    const btn = el("button", { "data-console-focus": "home-resume" });
    const wrap = el("div", {}, [btn]);
    const records = [record({ type: "childList", addedNodes: [wrap] })];
    assert.equal(mutationsAffectConsoleFocus(records), true);
  });

  it("flags attribute mutations on a focusable control", () => {
    const btn = el("button", { "data-console-focus": "chat-send" });
    const records = [
      record({ type: "attributes", attributeName: "disabled", target: btn }),
    ];
    assert.equal(mutationsAffectConsoleFocus(records), true);
  });

  it("ignores tabindex stamp noise", () => {
    const btn = el("button", { "data-console-focus": "library-card-1" });
    const records = [
      record({ type: "attributes", attributeName: "tabindex", target: btn }),
    ];
    assert.equal(mutationsAffectConsoleFocus(records), false);
    assert.equal(attributeMutationAffectsConsoleFocus(records[0]!), false);
  });

  it("ignores attribute noise on non-focusable nodes", () => {
    const img = el("img");
    const records = [
      record({ type: "attributes", attributeName: "hidden", target: img }),
    ];
    assert.equal(mutationsAffectConsoleFocus(records), false);
  });

  it("ignores empty childList noise", () => {
    const records = [record({ type: "childList" })];
    assert.equal(mutationsAffectConsoleFocus(records), false);
  });
});
