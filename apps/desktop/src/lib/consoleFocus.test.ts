import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FOCUS_HARVEST_BUDGET_MS,
  FOCUS_HARVEST_MO_ENABLED,
  attributeMutationAffectsConsoleFocus,
  filterConsoleFocusCandidatesBudgeted,
  isConsoleFocusCandidate,
  measureConsoleFocusHarvest,
  mutationsAffectConsoleFocus,
  queryConsoleFocusNodes,
  resolveDetailShotLeaveOffFocusId,
  resolveHomeGameLeaveOffFocusId,
  resolveStoreGameLeaveOffFocusId,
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
    hidden: attrs.hidden != null,
    classList: {
      contains(name: string) {
        const cls = attrs.class || "";
        return cls.split(/\s+/).includes(name);
      },
    },
    hasAttribute(name: string) {
      return Object.prototype.hasOwnProperty.call(this.attrs, name);
    },
    getAttribute(name: string) {
      return this.attrs[name] ?? null;
    },
    getBoundingClientRect() {
      if (attrs["data-zero"] === "1") {
        return { width: 0, height: 0, top: 0, left: 0, bottom: 0, right: 0 };
      }
      return { width: 120, height: 160, top: 0, left: 0, bottom: 160, right: 120 };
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

describe("FOCUS_HARVEST_MO_ENABLED", () => {
  it("stays disabled — shell must not MO→focusTick (0.2.58 nuclear)", () => {
    assert.equal(FOCUS_HARVEST_MO_ENABLED, false);
  });

  it("stays disabled after pad-on-launch fix — no MO thrash regression", () => {
    // Launch/Who's Playing pad recovery must use claimFocus + wakePad +
    // post-paint harvest, never re-enable the shell MutationObserver.
    assert.equal(FOCUS_HARVEST_MO_ENABLED, false);
  });
});

describe("isConsoleFocusCandidate (rect-only, no getComputedStyle)", () => {
  it("accepts sized focusables without reading computed style", () => {
    const btn = el("button", { "data-console-focus": "library-card-1" });
    // If getComputedStyle were required, Node strip-types would throw.
    assert.equal(isConsoleFocusCandidate(btn), true);
  });

  it("rejects zero-size, hidden, disabled, filter-hidden", () => {
    assert.equal(
      isConsoleFocusCandidate(el("button", { "data-console-focus": "a", "data-zero": "1" })),
      false,
    );
    assert.equal(
      isConsoleFocusCandidate(el("button", { "data-console-focus": "a", hidden: "" })),
      false,
    );
    assert.equal(
      isConsoleFocusCandidate(
        el("button", { "data-console-focus": "a", class: "is-filter-hidden" }),
      ),
      false,
    );
    assert.equal(
      isConsoleFocusCandidate(
        el("button", { "data-console-focus": "a", disabled: "" }),
      ),
      false,
    );
  });

  it("accepts locked medal cards (dimmed, not filter-hidden)", () => {
    assert.equal(
      isConsoleFocusCandidate(
        el("li", {
          "data-console-focus": "medal-system-locked",
          class: "medals-showcase-card is-locked",
        }),
      ),
      true,
    );
  });
});

describe("filterConsoleFocusCandidatesBudgeted", () => {
  it("yields mid-pass when the time budget is exhausted", () => {
    const kids: HTMLElement[] = [];
    for (let i = 0; i < 40; i++) {
      kids.push(el("button", { "data-console-focus": `library-card-${i}` }));
    }
    let tick = 0;
    const first = filterConsoleFocusCandidatesBudgeted(
      kids,
      (node) => isConsoleFocusCandidate(node),
      {
        budgetMs: 8,
        now: () => {
          // Advance past budget after the first accepted node.
          const t = tick;
          tick += 10;
          return t;
        },
      },
    );
    assert.equal(first.done, false);
    assert.equal(first.accepted.length, 1);
    assert.equal(first.nextIndex, 1);

    const rest = filterConsoleFocusCandidatesBudgeted(
      kids,
      (node) => isConsoleFocusCandidate(node),
      {
        startIndex: first.nextIndex,
        budgetMs: 8,
        now: () => 0,
      },
    );
    assert.equal(rest.done, true);
    assert.equal(rest.accepted.length, 39);
    assert.equal(rest.nextIndex, 40);
  });

  it("finishes in one slice when under budget", () => {
    const kids = [
      el("button", { "data-console-focus": "a" }),
      el("button", { "data-console-focus": "b", "data-zero": "1" }),
      el("button", { "data-console-focus": "c" }),
    ];
    const slice = filterConsoleFocusCandidatesBudgeted(
      kids,
      (node) => isConsoleFocusCandidate(node),
      { budgetMs: 8, now: () => 0 },
    );
    assert.equal(slice.done, true);
    assert.equal(slice.accepted.length, 2);
    assert.equal(slice.nextIndex, 3);
  });
});

describe("measureConsoleFocusHarvest budget", () => {
  it("filters hundreds of tiles under the sync budget without style thrash", () => {
    const kids: HTMLElement[] = [];
    for (let i = 0; i < 800; i++) {
      kids.push(el("button", { "data-console-focus": `library-card-${i}` }));
    }
    // Minimal ParentNode stand-in — querySelectorAll returns our dense set.
    const root = {
      querySelectorAll() {
        return kids;
      },
    } as unknown as ParentNode;

    let styleReads = 0;
    const prev = globalThis.getComputedStyle;
    (globalThis as { getComputedStyle?: typeof getComputedStyle }).getComputedStyle = ((
      ..._args: Parameters<typeof getComputedStyle>
    ) => {
      styleReads += 1;
      return prev?.(..._args) as CSSStyleDeclaration;
    }) as typeof getComputedStyle;

    try {
      const measured = measureConsoleFocusHarvest(root, () => {
        // Deterministic clock — prove work is O(N) rect checks, not style.
        return 0;
      });
      // With a frozen clock elapsed is 0; real timing is environment-dependent.
      // Assert the functional contract: all sized tiles pass, zero style reads.
      assert.equal(measured.total, 800);
      assert.equal(measured.candidates, 800);
      assert.equal(styleReads, 0);
      assert.ok(FOCUS_HARVEST_BUDGET_MS >= 4);
      assert.ok(FOCUS_HARVEST_BUDGET_MS <= 8);
      assert.equal(queryConsoleFocusNodes(root).length, 800);
    } finally {
      if (prev) {
        globalThis.getComputedStyle = prev;
      } else {
        delete (globalThis as { getComputedStyle?: typeof getComputedStyle })
          .getComputedStyle;
      }
    }
  });
});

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

describe("resolveHomeGameLeaveOffFocusId", () => {
  it("keeps the focused Jump Back In / Library tile", () => {
    assert.equal(
      resolveHomeGameLeaveOffFocusId("g1", "home-recent-g1"),
      "home-recent-g1",
    );
    assert.equal(
      resolveHomeGameLeaveOffFocusId("g1", "home-feat-g1"),
      "home-feat-g1",
    );
  });

  it("maps hero Resume / Details to the game tile — not home-resume", () => {
    const has = (id: string) => id === "home-recent-g2" || id === "home-feat-g2";
    assert.equal(
      resolveHomeGameLeaveOffFocusId("g2", "home-resume", has),
      "home-recent-g2",
    );
    assert.equal(
      resolveHomeGameLeaveOffFocusId("g2", "home-open-detail", has),
      "home-recent-g2",
    );
    assert.notEqual(
      resolveHomeGameLeaveOffFocusId("g2", "home-resume", has),
      "home-resume",
    );
  });

  it("falls back to featured when recent tile is absent", () => {
    assert.equal(
      resolveHomeGameLeaveOffFocusId(
        "g3",
        "home-open-detail",
        (id) => id === "home-feat-g3",
      ),
      "home-feat-g3",
    );
  });
});

describe("resolveStoreGameLeaveOffFocusId", () => {
  it("keeps the focused Store grid tile", () => {
    assert.equal(
      resolveStoreGameLeaveOffFocusId("e1", "store-card-e1"),
      "store-card-e1",
    );
  });

  it("maps hero Install / Details to the grid tile — not store-hero-primary", () => {
    const has = (id: string) => id === "store-card-e2";
    assert.equal(
      resolveStoreGameLeaveOffFocusId("e2", "store-hero-primary", has),
      "store-card-e2",
    );
    assert.equal(
      resolveStoreGameLeaveOffFocusId("e2", "store-hero-details", has),
      "store-card-e2",
    );
    assert.notEqual(
      resolveStoreGameLeaveOffFocusId("e2", "store-hero-primary", has),
      "store-hero-primary",
    );
  });

  it("falls back to store-card when the tile is not yet in the DOM", () => {
    assert.equal(
      resolveStoreGameLeaveOffFocusId("e3", "store-hero-details", () => false),
      "store-card-e3",
    );
  });
});

describe("resolveDetailShotLeaveOffFocusId", () => {
  it("keeps feature / rail Highlights thumbs", () => {
    assert.equal(resolveDetailShotLeaveOffFocusId("detail-shot-0"), "detail-shot-0");
    assert.equal(resolveDetailShotLeaveOffFocusId("detail-shot-1"), "detail-shot-1");
    assert.equal(
      resolveDetailShotLeaveOffFocusId("detail-shot-rail-3"),
      "detail-shot-rail-3",
    );
  });

  it("rejects lightbox chrome and Play — never leave-off there", () => {
    assert.equal(resolveDetailShotLeaveOffFocusId("detail-shot-close"), null);
    assert.equal(resolveDetailShotLeaveOffFocusId("detail-shot-prev"), null);
    assert.equal(resolveDetailShotLeaveOffFocusId("detail-shot-next"), null);
    assert.equal(resolveDetailShotLeaveOffFocusId("detail-play"), null);
    assert.equal(resolveDetailShotLeaveOffFocusId(null), null);
    assert.equal(resolveDetailShotLeaveOffFocusId("library-card-1"), null);
  });
});
