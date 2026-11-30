import type { ApiRequestHeader } from "@big-brain/shared";
import type { SafeFetchOptions } from "../fetch/safe-url-fetch.js";
import { parseAndValidateUrl } from "../fetch/safe-url-fetch.js";
import { apiRequestHeadersToFetchRecord } from "./api-request-headers.js";
import { assertGitHubFetchHost, parseGitHubRepoUrl } from "./github-repo.js";
import {
  GIT_MAX_FILE_BYTES,
  isGitTextPath,
  isSensitiveGitRepoPath,
  matchesGitPathPrefix,
  shouldSkipGitRepoPath,
} from "./git-path-filters.js";
import { normalizeApiRequestHeaders } from "./api-request-headers.js";

export type GitSnapshotConfig = {
  url: string;
  ref: string;
  pathPrefix?: string;
  maxFiles: number;
  headers?: ApiRequestHeader[];
  authorization?: string;
};

export type GitSnapshotResult = {
  repoUrl: string;
  finalUrl: string;
  ref: string;
  text: string;
  bytes: number;
  fileCount: number;
  repoLabel: string;
};

export type GitSnapshotFetchOptions = SafeFetchOptions & {
  /** Total UTF-8 bytes across all fetched file bodies. */
  contentMaxBytes: number;
};

type GitTreeEntry = {
  path?: string;
  mode?: string;
  type?: string;
  sha?: string;
  size?: number;
};

async function validateGithubUrl(raw: string, allowHttp: boolean): Promise<URL> {
  const parsed = parseAndValidateUrl(raw, allowHttp);
  assertGitHubFetchHost(parsed.hostname);
  return parsed;
}

async function githubGet(
  url: string,
  options: SafeFetchOptions,
  requestHeaders: ApiRequestHeader[],
  accept: string,
): Promise<{ finalUrl: string; body: Buffer }> {
  let current = await validateGithubUrl(url, options.allowHttp);
  let redirects = 0;
  const headers = apiRequestHeadersToFetchRecord(requestHeaders, {
    Accept: accept,
    "User-Agent": "BigBrainGitSnapshot/1.0",
    "X-GitHub-Api-Version": "2022-11-28",
  });

  let res: Response;
  for (;;) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs);
    try {
      res = await fetch(current.toString(), {
        redirect: "manual",
        signal: controller.signal,
        headers,
      });
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new Error(`Redirect ${res.status} without Location header`);
      if (redirects >= options.maxRedirects) throw new Error("Too many redirects");
      redirects += 1;
      const next = new URL(loc, current);
      current = await validateGithubUrl(next.toString(), options.allowHttp);
      continue;
    }

    if (res.status === 404) {
      throw new Error(
        "GitHub resource not found — check URL, branch/ref, and access (private repos need a token)",
      );
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        `GitHub API ${res.status} — private repos need Authorization: Bearer <token>`,
      );
    }
    if (!res.ok) {
      throw new Error(`GitHub request failed with HTTP ${res.status}`);
    }
    break;
  }

  const reader = res.body?.getReader();
  if (!reader) return { finalUrl: current.toString(), body: Buffer.alloc(0) };
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    if (total + value.length > options.maxBytes) {
      throw new Error("GitHub API response exceeded size limit");
    }
    chunks.push(value);
    total += value.length;
  }
  return {
    finalUrl: current.toString(),
    body: Buffer.concat(chunks.map((c) => Buffer.from(c))),
  };
}

async function resolveCommitSha(
  owner: string,
  repo: string,
  ref: string,
  options: SafeFetchOptions,
  requestHeaders: ApiRequestHeader[],
): Promise<string> {
  const refEnc = encodeURIComponent(ref.trim() || "main");
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${refEnc}`;
  const { body } = await githubGet(
    url,
    options,
    requestHeaders,
    "application/vnd.github+json",
  );
  const parsed = JSON.parse(body.toString("utf8")) as { sha?: string };
  if (!parsed.sha) throw new Error("Could not resolve ref to a commit");
  return parsed.sha;
}

async function fetchRecursiveTree(
  owner: string,
  repo: string,
  commitSha: string,
  options: SafeFetchOptions,
  requestHeaders: ApiRequestHeader[],
): Promise<GitTreeEntry[]> {
  const url = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${commitSha}?recursive=1`;
  const { body } = await githubGet(
    url,
    options,
    requestHeaders,
    "application/vnd.github+json",
  );
  const parsed = JSON.parse(body.toString("utf8")) as {
    truncated?: boolean;
    tree?: GitTreeEntry[];
  };
  if (parsed.truncated) {
    throw new Error(
      "Repository has too many paths for one tree listing — narrow with path prefix (e.g. docs/)",
    );
  }
  return parsed.tree ?? [];
}

function rawFileUrl(
  owner: string,
  repo: string,
  commitSha: string,
  filePath: string,
): string {
  const segments = filePath.split("/").map((s) => encodeURIComponent(s));
  return `https://raw.githubusercontent.com/${owner}/${repo}/${commitSha}/${segments.join("/")}`;
}

async function fetchGitSnapshotFromGitHubApi(
  config: GitSnapshotConfig,
  options: GitSnapshotFetchOptions,
  requestHeaders: ApiRequestHeader[],
): Promise<GitSnapshotResult> {
  const { owner, repo } = parseGitHubRepoUrl(config.url);
  const ref = config.ref.trim() || "main";
  const commitSha = await resolveCommitSha(
    owner,
    repo,
    ref,
    options,
    requestHeaders,
  );

  const tree = await fetchRecursiveTree(
    owner,
    repo,
    commitSha,
    options,
    requestHeaders,
  );

  const candidates = tree
    .filter((e) => e.type === "blob" && e.path)
    .map((e) => e as GitTreeEntry & { path: string })
    .filter((e) => !shouldSkipGitRepoPath(e.path))
    .filter((e) => matchesGitPathPrefix(e.path, config.pathPrefix))
    .filter((e) => isGitTextPath(e.path))
    .filter((e) => !isSensitiveGitRepoPath(e.path))
    .filter((e) => (e.size ?? 0) <= GIT_MAX_FILE_BYTES || e.size === undefined)
    .sort((a, b) => a.path.localeCompare(b.path));

  const toFetch = candidates.slice(0, config.maxFiles);
  const perFileOpts = {
    ...options,
    maxBytes: Math.min(options.maxBytes, GIT_MAX_FILE_BYTES),
  };

  const concurrency = 8;
  type FetchedBlock = { path: string; text: string; bytes: number };
  const fetchedBlocks: FetchedBlock[] = [];
  let totalContentBytes = 0;

  async function fetchOne(entry: GitTreeEntry & { path: string }): Promise<FetchedBlock | null> {
    const fileUrl = rawFileUrl(owner, repo, commitSha, entry.path);
    let body: Buffer;
    try {
      const res = await githubGet(
        fileUrl,
        perFileOpts,
        requestHeaders,
        "text/plain",
      );
      body = res.body;
    } catch {
      return null;
    }
    if (body.includes(0)) return null;
    const decoded = body.toString("utf8").trim();
    if (!decoded) return null;
    return { path: entry.path, text: `## File: ${entry.path}\n\n${decoded}`, bytes: body.length };
  }

  for (let i = 0; i < toFetch.length; i += concurrency) {
    if (totalContentBytes >= options.contentMaxBytes) break;
    const batch = toFetch.slice(i, i + concurrency);
    const results = await Promise.all(batch.map((e) => fetchOne(e)));
    for (const item of results) {
      if (!item) continue;
      if (totalContentBytes + item.bytes > options.contentMaxBytes) break;
      fetchedBlocks.push(item);
      totalContentBytes += item.bytes;
    }
  }

  fetchedBlocks.sort((a, b) => a.path.localeCompare(b.path));
  const fileCount = fetchedBlocks.length;
  const blocks = fetchedBlocks.map((b) => b.text);

  if (fileCount === 0) {
    throw new Error(
      "No text files matched (check ref, path prefix, or file types under skipped folders)",
    );
  }

  const text = blocks.join("\n\n").trim();
  const treeUrl = `https://api.github.com/repos/${owner}/${repo}/git/trees/${commitSha}`;

  return {
    repoUrl: config.url,
    finalUrl: treeUrl,
    ref,
    text,
    bytes: Buffer.byteLength(text, "utf8"),
    fileCount,
    repoLabel: `${owner}/${repo}`,
  };
}

export async function fetchGitSnapshot(
  config: GitSnapshotConfig,
  options: GitSnapshotFetchOptions,
): Promise<GitSnapshotResult> {
  const requestHeaders = normalizeApiRequestHeaders(
    config.headers,
    config.authorization,
  );
  return fetchGitSnapshotFromGitHubApi(config, options, requestHeaders);
}