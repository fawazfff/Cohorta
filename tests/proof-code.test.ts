import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { dailyProofCode } from "../lib/proof-code.ts";

test("daily proof codes are secret-bound and specific to a member and date", () => {
  const previousSecret = process.env.COHORTA_PROOF_SECRET;
  process.env.COHORTA_PROOF_SECRET = "test-only-proof-secret";
  try {
    const code = dailyProofCode("commitment-1", "member-1", "2026-12-24");
    assert.match(code, /^[A-F0-9]{6}$/);
    assert.notEqual(code, dailyProofCode("commitment-1", "member-2", "2026-12-24"));
    assert.notEqual(code, dailyProofCode("commitment-1", "member-1", "2026-12-25"));
    const predictable = createHash("sha256")
      .update("cohorta:commitment-1:member-1:2026-12-24")
      .digest("hex")
      .slice(0, 6)
      .toUpperCase();
    assert.notEqual(code, predictable);
  } finally {
    if (previousSecret === undefined) delete process.env.COHORTA_PROOF_SECRET;
    else process.env.COHORTA_PROOF_SECRET = previousSecret;
  }
});
