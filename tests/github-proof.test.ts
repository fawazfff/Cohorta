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

test("verifies pull-request freshness from its latest commit, not comments or metadata edits", async () => {
  const nowMs = Date.parse("2026-12-24T12:00:00Z");
  const url = "https://github.com/fawazfff/Cohorta/pull/6";
  const fetchPr = (commitDate: string) => async (requestedUrl: string) => {
    if (requestedUrl.endsWith("/pulls/6")) {
      return new Response(JSON.stringify({
        updated_at: "2026-12-24T11:59:00Z",
        user: { login: "fawazfff" },
        head: { sha: "919388b74ce14293dcb29d546bf46cc0b252b78a" },
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      author: { login: "someone-else" },
      commit: { committer: { date: commitDate } },
    }), { status: 200 });
  };
  const fresh = await verifyGithubProof(url, {
    nowMs,
    fetchFn: fetchPr("2026-12-24T10:00:00Z"),
  });
  assert.equal(fresh.status, "verified");
  // PR author wins over the head commit author for identity binding.
  assert.equal(fresh.author, "fawazfff");
  const stale = await verifyGithubProof(url, {
    nowMs,
    fetchFn: fetchPr("2026-12-20T10:00:00Z"),
  });
  assert.equal(stale.status, "rejected");
});

test("resolves pull-request head commits from fork repositories", async () => {
  const nowMs = Date.parse("2026-12-24T12:00:00Z");
  const requested: string[] = [];
  const result = await verifyGithubProof("https://github.com/upstream/project/pull/12", {
    nowMs,
    fetchFn: async (url: string) => {
      requested.push(url);
      if (url.endsWith("/pulls/12")) {
        return new Response(JSON.stringify({
          updated_at: "2026-12-24T11:59:00Z",
          head: {
            sha: "919388b74ce14293dcb29d546bf46cc0b252b78a",
            repo: { full_name: "contributor/project-fork" },
          },
        }), { status: 200 });
      }
      return new Response(JSON.stringify({
        author: { login: "contributor" },
        commit: { committer: { date: "2026-12-24T10:00:00Z" } },
      }), { status: 200 });
    },
  });
  assert.equal(result.status, "verified");
  // No PR user in the payload: fall back to the head commit author.
  assert.equal(result.author, "contributor");
  assert.ok(requested.some(url => url.includes("/repos/contributor/project-fork/commits/")));
});

test("verifies a fresh commit, rejects stale and missing proofs", async () => {
  const nowMs = Date.parse("2026-12-24T12:00:00Z");
  const url = "https://github.com/fawazfff/Cohorta/commit/919388b74ce14293dcb29d546bf46cc0b252b78a";
  const fresh = await verifyGithubProof(url, { nowMs, fetchFn: fakeFetch(200, {
    author: { login: "fawazfff" },
    committer: { login: "web-flow" },
    commit: { committer: { date: "2026-12-24T10:00:00Z" } },
  }) });
  assert.equal(fresh.status, "verified");
  assert.equal(fresh.author, "fawazfff");
  const stale = await verifyGithubProof(url, { nowMs, fetchFn: fakeFetch(200, {
    author: { login: "fawazfff" },
    commit: { committer: { date: "2026-12-20T10:00:00Z" } },
  }) });
  assert.equal(stale.status, "rejected");
  assert.equal(stale.author, "fawazfff");
  const missing = await verifyGithubProof(url, { nowMs, fetchFn: fakeFetch(404, { message: "Not Found" }) });
  assert.equal(missing.status, "rejected");
  const other = await verifyGithubProof("https://example.com/proof", { nowMs, fetchFn: fakeFetch(200, {}) });
  assert.equal(other.status, "not_github");
});

test("commit author falls back to committer, malformed logins are dropped", async () => {
  const nowMs = Date.parse("2026-12-24T12:00:00Z");
  const url = "https://github.com/fawazfff/Cohorta/commit/919388b74ce14293dcb29d546bf46cc0b252b78a";
  const commit = { committer: { date: "2026-12-24T10:00:00Z" } };

  // GitHub reports author: null when the git email matches no account.
  const committerOnly = await verifyGithubProof(url, { nowMs, fetchFn: fakeFetch(200, {
    author: null, committer: { login: "fawazfff" }, commit,
  }) });
  assert.equal(committerOnly.status, "verified");
  assert.equal(committerOnly.author, "fawazfff");

  const noAuthor = await verifyGithubProof(url, { nowMs, fetchFn: fakeFetch(200, { commit }) });
  assert.equal(noAuthor.status, "verified");
  assert.equal(noAuthor.author, undefined);

  const malformed = await verifyGithubProof(url, { nowMs, fetchFn: fakeFetch(200, {
    author: { login: "bad login @x" }, committer: { login: "-also-bad-" }, commit,
  }) });
  assert.equal(malformed.status, "verified");
  assert.equal(malformed.author, undefined);
});
