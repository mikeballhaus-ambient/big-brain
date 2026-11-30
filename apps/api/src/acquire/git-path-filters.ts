/** Paths included when building a GitHub text snapshot. */

export const GIT_TEXT_EXT = new Set([
  ".md",
  ".markdown",
  ".mdx",
  ".txt",
  ".rst",
  ".adoc",
  ".asciidoc",
  ".csv",
  ".yaml",
  ".yml",
  ".toml",
  ".sql",
  ".json",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".py",
  ".sh",
  ".bash",
  ".go",
  ".rs",
  ".java",
  ".kt",
  ".swift",
  ".rb",
  ".php",
  ".vue",
  ".svelte",
  ".css",
  ".scss",
  ".html",
  ".htm",
  ".xml",
  ".ini",
  ".cfg",
  ".conf",
]);

const GIT_TEXT_BASENAMES = new Set([
  "readme",
  "license",
  "licence",
  "changelog",
  "contributing",
  "authors",
  "copying",
  "dockerfile",
  "makefile",
]);

export const GIT_SKIP_DIR = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "coverage",
  "__pycache__",
  "vendor",
  ".next",
  "target",
  ".cache",
  ".turbo",
  ".pnpm-store",
]);

export const GIT_MAX_FILE_BYTES = 512 * 1024;

export function shouldSkipGitRepoPath(relativePath: string): boolean {
  const parts = relativePath.split("/").filter(Boolean);
  return parts.some((p) => GIT_SKIP_DIR.has(p.toLowerCase()));
}

export function isSensitiveGitRepoPath(relativePath: string): boolean {
  const lower = relativePath.toLowerCase();
  const base = lower.slice(lower.lastIndexOf("/") + 1);
  if (base === ".env" || base.startsWith(".env.")) return true;
  if (base.includes("credentials") || base.includes("secret")) return true;
  if (base.endsWith(".pem") || base.endsWith(".p12") || base.endsWith(".key")) {
    return true;
  }
  if (base === "id_rsa" || base === "id_dsa" || base === "id_ed25519") return true;
  return false;
}

export function isGitTextPath(relativePath: string): boolean {
  const lower = relativePath.toLowerCase();
  const base = lower.slice(lower.lastIndexOf("/") + 1);
  if (GIT_TEXT_BASENAMES.has(base)) return true;
  const dot = lower.lastIndexOf(".");
  if (dot < 0) return false;
  return GIT_TEXT_EXT.has(lower.slice(dot));
}

export function matchesGitPathPrefix(
  relativePath: string,
  pathPrefix: string | undefined,
): boolean {
  const prefix = pathPrefix?.trim().replace(/^\/*/, "").replace(/\/*$/, "");
  if (!prefix) return true;
  const normalized = `${prefix}/`;
  return relativePath === prefix || relativePath.startsWith(normalized);
}