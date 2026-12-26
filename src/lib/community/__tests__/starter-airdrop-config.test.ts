import assert from "node:assert/strict";
import { describe, it } from "node:test";

describe("community starter airdrop env defaults", () => {
  it("exposes per-user and pool cap helpers", async () => {
    const {
      getCommunityStarterPerUserMcb,
      getCommunityStarterAirdropCapMcb,
    } = await import("../../mcb-utility-config");
    assert.equal(getCommunityStarterPerUserMcb(), 1000);
    assert.equal(getCommunityStarterAirdropCapMcb(), 500_000);
  });
});