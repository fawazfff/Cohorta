// Objective verification for build-in-public daily check-ins.
// A github.com commit or pull-request proof URL is checked against the
// GitHub public API: it must exist and be fresh (<=36h old). Non-GitHub
// proofs are untouched and keep working as peer-reviewed links.

export type GithubProofRef =
  | { kind: "commit"; owner: string; repo: string; sha: string }
  | { kind: "pull"; owner: string; repo: string; number: number };

export type GithubProofResult = {
  status: "verified" | "rejected" | "not_github";
  reason: string;
  ref?: GithubProofRef;
  activityAt?: string;
};

const OWNER_REPO = /^[A-Za-z0-9_.-]+$/;

export function parseGithubProofUrl(raw: string): GithubProofRef | null {
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== "https:" || url.hostname !== "github.com") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 4) return null;
  const [owner, repo, kind, id] = parts;
  if (!OWNER_REPO.test(owner) || !OWNER_REPO.test(repo)) return null;
  if (kind === "commit" && /^[0-9a-f]{7,40}$/i.test(id)) {
    return { kind: "commit", owner, repo, sha: id };
  }
  if (kind === "pull" && /^\d+$/.test(id)) {
    return { kind: "pull", owner, repo, number: Number(id) };
  }
  return null;
}

export function isFreshProof(activityAtIso: string, nowMs: number, maxAgeHours = 36): boolean {
  const t = new Date(activityAtIso).getTime();
  if (!Number.isFinite(t)) return false;
  const ageMs = nowMs - t;
  return ageMs >= -60 * 60 * 1000 && ageMs <= maxAgeHours * 3600 * 1000;
}

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

export async function verifyGithubProof(
  rawUrl: string,
  options: { nowMs?: number; fetchFn?: FetchFn; token?: string } = {},
): Promise<GithubProofResult> {
  const ref = parseGithubProofUrl(rawUrl);
  if (!ref) {
    // A github.com URL that is not a commit/PR cannot be objectively
    // verified; treat it as a normal peer-reviewed proof link.
    return { status: "not_github", reason: "Not a GitHub commit or pull-request URL." };
  }
  const nowMs = options.nowMs ?? Date.now();
  const fetchFn = options.fetchFn ?? fetch;
  const apiUrl = ref.kind === "commit"
    ? `https://api.github.com/repos/${ref.owner}/${ref.repo}/commits/${ref.sha}`
    : `https://api.github.com/repos/${ref.owner}/${ref.repo}/pulls/${ref.number}`;
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "cohorta-proof-verifier",
    ...(options.token || process.env.GITHUB_TOKEN
      ? { Authorization: `Bearer ${options.token || process.env.GITHUB_TOKEN}` }
      : {}),
  };
  let response: Response;
  try {
    response = await fetchFn(apiUrl, { headers, signal: AbortSignal.timeout(8000) });
  } catch {
    return { status: "rejected", ref, reason: "Could not reach GitHub to verify this proof. Try again." };
  }
  if (response.status === 404) {
    return { status: "rejected", ref, reason: "That GitHub commit/pull request does not exist (or is private)." };
  }
  if (!response.ok) {
    return { status: "rejected", ref, reason: `GitHub verification failed (${response.status}). Try again.` };
  }
  const data = await response.json().catch(() => null) as
    | { commit?: { committer?: { date?: string }; author?: { date?: string } }; head?: { sha?: string; repo?: { full_name?: string } | null } }
    | null;
  let activityAt: string | undefined;
  if (ref.kind === "commit") {
    activityAt = data?.commit?.committer?.date || data?.commit?.author?.date;
  } else {
    // PR updated_at also changes for comments, labels and reviews. Use the
    // latest commit on the PR branch so discussion-only activity cannot pass
    // the build-in-public freshness check.
    const headSha = data?.head?.sha;
    const headRepository = data?.head?.repo?.full_name || `${ref.owner}/${ref.repo}`;
    const [headOwner, headRepo] = headRepository.split("/");
    if (!headSha || !/^[0-9a-f]{40}$/i.test(headSha) ||
      !headOwner || !headRepo || !OWNER_REPO.test(headOwner) || !OWNER_REPO.test(headRepo)) {
      return { status: "rejected", ref, reason: "GitHub did not return the pull request's latest commit." };
    }
    try {
      const headResponse = await fetchFn(
        `https://api.github.com/repos/${headOwner}/${headRepo}/commits/${headSha}`,
        { headers, signal: AbortSignal.timeout(8000) },
      );
      if (!headResponse.ok) {
        return { status: "rejected", ref, reason: `Could not verify the pull request's latest commit (${headResponse.status}). Try again.` };
      }
      const headCommit = await headResponse.json().catch(() => null) as
        | { commit?: { committer?: { date?: string }; author?: { date?: string } } }
        | null;
      activityAt = headCommit?.commit?.committer?.date || headCommit?.commit?.author?.date;
    } catch {
      return { status: "rejected", ref, reason: "Could not reach GitHub to verify the pull request's latest commit. Try again." };
    }
  }
  if (!activityAt) {
    return { status: "rejected", ref, reason: "GitHub did not return a date for this proof." };
  }
  if (!isFreshProof(activityAt, nowMs)) {
    return { status: "rejected", ref, activityAt, reason: "That GitHub activity is older than 36 hours. Post today's work." };
  }
  return { status: "verified", ref, activityAt, reason: "Verified on GitHub." };
}
