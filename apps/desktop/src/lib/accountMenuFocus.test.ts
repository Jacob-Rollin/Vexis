import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ACCOUNT_OPENER_FOCUS_ID,
  ACCOUNT_STATUS_TOGGLE_FOCUS_ID,
  accountMenuColumnJump,
  accountStatusOptionFocusId,
  isAccountBountyFocusId,
  isAccountMenuFocusId,
  isAccountStatusOptionFocusId,
  resolveAccountLeaveOffFocusId,
} from "./accountMenuFocus.ts";

describe("accountMenuColumnJump", () => {
  it("Right from menu rows lands on first bounty", () => {
    assert.equal(
      accountMenuColumnJump("right", "account-profile", "account-bounty-a"),
      "account-bounty-a",
    );
    assert.equal(
      accountMenuColumnJump("right", "account-settings", "account-bounty-a"),
      "account-bounty-a",
    );
    assert.equal(
      accountMenuColumnJump("right", "account-status-online", "account-bounty-a"),
      "account-bounty-a",
    );
  });

  it("Right with no bounties consumes the press", () => {
    assert.equal(
      accountMenuColumnJump("right", "account-profile", null),
      false,
    );
  });

  it("Left from a bounty returns to My profile", () => {
    assert.equal(
      accountMenuColumnJump("left", "account-bounty-a", "account-bounty-a"),
      "account-profile",
    );
  });

  it("Up/Down and already-on-bounty Right fall through", () => {
    assert.equal(
      accountMenuColumnJump("down", "account-profile", "account-bounty-a"),
      undefined,
    );
    assert.equal(
      accountMenuColumnJump("right", "account-bounty-a", "account-bounty-b"),
      undefined,
    );
    assert.equal(
      accountMenuColumnJump("left", "account-profile", "account-bounty-a"),
      undefined,
    );
  });

  it("ignores non-account focus ids", () => {
    assert.equal(
      accountMenuColumnJump("right", "home-resume", "account-bounty-a"),
      undefined,
    );
  });

  it("traps Left/Right while the status selector is open", () => {
    assert.equal(
      accountMenuColumnJump("right", "account-status-online", "account-bounty-a", {
        statusSelectorOpen: true,
      }),
      false,
    );
    assert.equal(
      accountMenuColumnJump("left", "account-status-away", "account-bounty-a", {
        statusSelectorOpen: true,
      }),
      false,
    );
    assert.equal(
      accountMenuColumnJump("down", "account-status-online", "account-bounty-a", {
        statusSelectorOpen: true,
      }),
      undefined,
    );
  });
});

describe("account menu focus id helpers", () => {
  it("classifies bounty vs menu ids", () => {
    assert.equal(isAccountBountyFocusId("account-bounty-x"), true);
    assert.equal(isAccountBountyFocusId("account-profile"), false);
    assert.equal(isAccountMenuFocusId("account-settings"), true);
    assert.equal(isAccountMenuFocusId("profile"), false);
  });

  it("classifies status option ids and builds current-choice focus id", () => {
    assert.equal(isAccountStatusOptionFocusId("account-status-online"), true);
    assert.equal(isAccountStatusOptionFocusId("account-status-away"), true);
    assert.equal(isAccountStatusOptionFocusId("account-status-offline"), true);
    assert.equal(
      isAccountStatusOptionFocusId(ACCOUNT_STATUS_TOGGLE_FOCUS_ID),
      false,
    );
    assert.equal(isAccountStatusOptionFocusId("account-settings"), false);
    assert.equal(accountStatusOptionFocusId("away"), "account-status-away");
    assert.equal(ACCOUNT_STATUS_TOGGLE_FOCUS_ID, "account-status-toggle");
  });

  it("resolveAccountLeaveOffFocusId prefers pad ring and skips account-*", () => {
    assert.equal(
      resolveAccountLeaveOffFocusId("library-card-42"),
      "library-card-42",
    );
    assert.equal(
      resolveAccountLeaveOffFocusId("account-profile", "home-resume"),
      "home-resume",
    );
    assert.equal(
      resolveAccountLeaveOffFocusId("account-settings", "account-profile"),
      ACCOUNT_OPENER_FOCUS_ID,
    );
    assert.equal(resolveAccountLeaveOffFocusId(null, null), ACCOUNT_OPENER_FOCUS_ID);
  });
});
