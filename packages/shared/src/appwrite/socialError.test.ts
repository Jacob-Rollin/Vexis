import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dualPartyPermissions, formatSocialError } from "./socialError.ts";

describe("dualPartyPermissions", () => {
  it("grants only users role strings (client-valid Appwrite roles)", () => {
    const perms = dualPartyPermissions(
      "6b0cde5a0026dd48c7f8",
      "aaaaaaaaaaaaaaaaaaaa",
    );
    assert.deepEqual(perms, [
      'read("users")',
      'update("users")',
      'delete("users")',
    ]);
  });
});

describe("formatSocialError", () => {
  it("hides raw Appwrite permission lists", () => {
    const raw =
      "Permissions must be one of: (any, users, user:6b0cde5a0026dd48c7f8, user:6b0cde5a0026dd48c7f8/unverified, users/unverified)";
    assert.equal(
      formatSocialError(raw, "Could not send friend request."),
      "Could not update sharing permissions. Try again in a moment.",
    );
  });

  it("keeps intentional app messages", () => {
    assert.equal(
      formatSocialError(new Error("No player found with that username.")),
      "No player found with that username.",
    );
  });

  it("uses fallback for opaque Appwrite strings", () => {
    assert.equal(
      formatSocialError(
        new Error(
          'Invalid document structure: Missing required attribute "foo"',
        ),
        "Could not send friend request.",
      ),
      "Could not send friend request.",
    );
  });
});
