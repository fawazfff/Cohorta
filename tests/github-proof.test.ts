import test from "node:test";
import assert from "node:assert/strict";
import { isFreshProof, parseGithubProofUrl, verifyGithubProof } from "../lib/github-proof.ts";

test("parses commit and PR proof URLs only", () => {
  assert.deepEqual(
    parseGithubProofUrl("https://github.com/fawazfff/Cohorta/commit/919388b74ce14293dcb29d546bf46cc0b252b78a"),
    { kind: "commit", owner: "fawazfff", repo: "Cohorta", sha: "919388b74ce14293dcb29d546bf46cc0b252b78a" },
  );
  assert.deepEqual(
    parseGithubProofUrl("https://github.com/fawazfff/Cohorta/pull/2"),
    { kind: "pull", owner: "fawazfff", repo: "Cohorta", number: 2 },
  );
  assert.equal(parseGithubProofUrl("https://github.com/fawazfff/Cohorta"), null);
  assert.equal(parseGithubProofUrl("https://example.com/commit/abc1234"), null);
  assert.equal(parseGithubProofUrl("https://github.com/fawazfff/Cohorta/commit/notasha"), null);
});

test("freshness window is 36 hours", () => {
  const now = Date.parse("2026-12-24T12:00:00Z");
  assert.equal(isFreshProof("2026-12-24T01:00:00Z", now), true);
  assert.equal(isFreshProof("2026-12-23T01:00:00Z", now), true);
  assert.equal(isFreshProof("2026-12-22T23:00:00Z", now), false);
  assert.equal(isFreshProof("not-a-date", now), false);
});

function fakeFetch(status: number, body: unknown) {
  return async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

test("verifies a fresh commit, rejects stale and missing proofs", async () => {
  const nowMs = Date.parse("2026-12-24T12:00:00Z");
  const url = "https://github.com/fawazfff/Cohorta/commit/919388b74ce14293dcb29d546bf46cc0b252b78a";
  const fresh = await verifyGithubProof(url, { nowMs, fetchFn: fakeFetch(200, { commit: { committer: { date: "2026-12-24T10:00:00Z" } } }) });
  assert.equal(fresh.status, "verified");
  const stale = await verifyGithubProof(url, { nowMs, fetchFn: fakeFetch(200, { commit: { committer: { date: "2026-12-20T10:00:00Z" } } }) });
  assert.equal(stale.status, "rejected");
  const missing = await verifyGithubProof(url, { nowMs, fetchFn: fakeFetch(404, { message: "Not Found" }) });
  assert.equal(missing.status, "rejected");
  const other = await verifyGithubProof("https://example.com/proof", { nowMs, fetchFn: fakeFetch(200, {}) });
  assert.equal(other.status, "not_github");
});
