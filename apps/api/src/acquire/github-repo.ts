const GITHUB_HOSTS = new Set(["github.com", "www.github.com"]);

export type ParsedGitHubRepo = {
  owner: string;
  repo: string;
};

export function parseGitHubRepoUrl(raw: string): ParsedGitHubRepo {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("Invalid Git repository URL");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Git repository URL must use https");
  }
  if (!GITHUB_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error("v1 supports github.com repositories only");
  }
  const parts = parsed.pathname.replace(/^\//, "").split("/").filter(Boolean);
  if (parts.length < 2) {
    throw new Error("Expected https://github.com/owner/repo");
  }
  const owner = parts[0]!;
  const repo = parts[1]!.replace(/\.git$/i, "");
  if (!owner || !repo) throw new Error("Invalid GitHub owner or repo name");
  return { owner, repo };
}

export function refToZipPath(ref: string): string {
  const trimmed = ref.trim();
  if (trimmed.startsWith("refs/")) return trimmed;
  return `refs/heads/${trimmed}`;
}

export function githubArchiveUrl(owner: string, repo: string, ref: string): string {
  const refPath = refToZipPath(ref);
  return `https://codeload.github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/zip/${refPath}`;
}

const GITHUB_FETCH_HOSTS = new Set([
  "github.com",
  "www.github.com",
  "codeload.github.com",
  "api.github.com",
  "raw.githubusercontent.com",
]);

export function assertGitHubFetchHost(hostname: string): void {
  const h = hostname.toLowerCase();
  if (!GITHUB_FETCH_HOSTS.has(h)) {
    throw new Error(`Git fetch host not allowed: ${hostname}`);
  }
}