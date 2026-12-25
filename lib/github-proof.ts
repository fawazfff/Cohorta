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
  // GitHub login the proof is attributed to, when GitHub reports one:
  // commit author (falling back to committer), or for a PR the PR author
  // (falling back to the head commit's author/committer). Callers use it
  // to bind a member to one GitHub account across check-ins.
  author?: string;
};

const OWNER_REPO = /^[A-Za-z0-9_.-]+$/;
// GitHub logins: alphanumeric or single hyphens, not starting/ending with
// a hyphen, max 39 chars. Anything else is dropped rather than trusted,
// since the login is embedded in stored verification details.
const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

function cleanLogin(value: unknown): string | undefined {
  return typeof value === "string" && GITHUB_LOGIN.test(value) ? value : undefined;
}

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
    | {
        // Top-level author/committer/user are GitHub user objects (login);
        // commit.author/committer are git identities (name/email/date).
        author?: { login?: string } | null;
        committer?: { login?: string } | null;
        user?: { login?: string } | null;
        commit?: { committer?: { date?: string }; author?: { date?: string } };
        head?: { sha?: string; repo?: { full_name?: string } | null };
      }
    | null;
  let activityAt: string | undefined;
  let author: string | undefined;
  if (ref.kind === "commit") {
    activityAt = data?.commit?.committer?.date || data?.commit?.author?.date;
    author = cleanLogin(data?.author?.login) ?? cleanLogin(data?.committer?.login);
  } else {
    author = cleanLogin(data?.user?.login);
    // PR updated_at also changes for comments, labels and reviews. Use the
    // latest commit on the PR branch so discussion-only activity cannot pass
    // the build-in-public freshness check.
    const headSha = data?.head?.sha;
    const headRepository = data?.head?.repo?.full_name || `${ref.owner}/${ref.repo}`;
    const [headOwner, headRepo] = headRepository.split("/");
    if (!headSha || !/^[0-9a-f]{40}$/i.test(headSha) ||
      !headOwner || !headRepo || !OWNER_REPO.test(headOwner) || !OWNER_REPO.test(headRepo)) {
      return { status: "rejected", ref, author, reason: "GitHub did not return the pull request's latest commit." };
    }
    try {
      const headResponse = await fetchFn(
        `https://api.github.com/repos/${headOwner}/${headRepo}/commits/${headSha}`,
        { headers, signal: AbortSignal.timeout(8000) },
      );
      if (!headResponse.ok) {
        return { status: "rejected", ref, author, reason: `Could not verify the pull request's latest commit (${headResponse.status}). Try again.` };
      }
      const headCommit = await headResponse.json().catch(() => null) as
        | {
            author?: { login?: string } | null;
            committer?: { login?: string } | null;
            commit?: { committer?: { date?: string }; author?: { date?: string } };
          }
        | null;
      activityAt = headCommit?.commit?.committer?.date || headCommit?.commit?.author?.date;
      // The PR author is the stable identity for author binding; only
      // fall back to the head commit's author/committer when GitHub does
      // not report a PR user (e.g. a deleted account).
      author ??= cleanLogin(headCommit?.author?.login) ?? cleanLogin(headCommit?.committer?.login);
    } catch {
      return { status: "rejected", ref, author, reason: "Could not reach GitHub to verify the pull request's latest commit. Try again." };
    }
  }
  if (!activityAt) {
    return { status: "rejected", ref, author, reason: "GitHub did not return a date for this proof." };
  }
  if (!isFreshProof(activityAt, nowMs)) {
    return { status: "rejected", ref, activityAt, author, reason: "That GitHub activity is older than 36 hours. Post today's work." };
  }
  return { status: "verified", ref, activityAt, author, reason: "Verified on GitHub." };
}
