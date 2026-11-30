import { validateUrlForFetch } from "../fetch/safe-url-fetch.js";
import type { Env } from "../env.js";

export async function validateMcpHttpUrl(
  raw: string,
  env: Env,
): Promise<URL> {
  return validateUrlForFetch(
    raw.trim(),
    env.ALLOW_HTTP_URL_FETCH,
    env.URL_FETCH_ALLOWLIST_HOSTS,
  );
}