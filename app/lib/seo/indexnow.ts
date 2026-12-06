import { SITE_URL } from "~/lib/seo/constants";

const INDEXNOW_ENDPOINT = "https://api.indexnow.org/IndexNow";
const INDEXNOW_MAX_URLS = 100;
const INDEXNOW_TIMEOUT_MS = 4000;

export const INDEXNOW_KEY_VAR = "INDEXNOW_KEY";

/**
 * Read optional `INDEXNOW_KEY` from Worker bindings without unsafe assertions.
 */
export function indexNowKeyFromEnv(env: object): string | undefined {
  if (!(INDEXNOW_KEY_VAR in env)) return undefined;
  const value = (env as Record<string, unknown>)[INDEXNOW_KEY_VAR];
  return typeof value === "string" ? value : undefined;
}

/**
 * Valid IndexNow keys are 8–128 characters of [a-zA-Z0-9-].
 * Returns null when the env var is unset or malformed so callers no-op cleanly.
 */
export function parseIndexNowKey(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9-]{8,128}$/.test(trimmed)) return null;
  return trimmed;
}

/**
 * Match `GET /<key>.txt` for IndexNow host verification.
 * Returns a plain-text 200 response or null when the request does not match.
 */
export function matchIndexNowKeyResponse(
  pathname: string,
  rawKey: string | undefined,
): Response | null {
  const key = parseIndexNowKey(rawKey);
  if (!key) return null;
  if (pathname !== `/${key}.txt`) return null;
  return new Response(key, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
    },
  });
}

/** Build the JSON payload IndexNow expects, deduplicating and capping URLs. */
export function buildIndexNowPayload(
  pathsOrUrls: readonly string[],
  key: string,
) {
  const site = new URL(SITE_URL);
  const urlList: string[] = [];
  const seen = new Set<string>();
  for (const item of pathsOrUrls) {
    if (!item) continue;
    let href: string;
    try {
      const resolved = new URL(item, site);
      if (resolved.host !== site.host) continue;
      href = resolved.href;
    } catch {
      continue;
    }
    if (seen.has(href)) continue;
    seen.add(href);
    urlList.push(href);
    if (urlList.length >= INDEXNOW_MAX_URLS) break;
  }

  return {
    host: site.host,
    key,
    keyLocation: `${SITE_URL}/${key}.txt`,
    urlList,
  };
}

/**
 * Notify IndexNow (Bing, DuckDuckGo, ChatGPT Search, Yandex, Seznam) of fresh
 * story URLs. Best-effort: never throws into the caller.
 */
export async function submitIndexNowUrls(
  pathsOrUrls: readonly string[],
  rawKey: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<{ submitted: number; status?: number }> {
  const key = parseIndexNowKey(rawKey);
  if (!key) return { submitted: 0 };

  const payload = buildIndexNowPayload(pathsOrUrls, key);
  if (payload.urlList.length === 0) return { submitted: 0 };

  try {
    const response = await fetchImpl(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(INDEXNOW_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.warn(`IndexNow returned HTTP ${response.status}`);
    }
    return { submitted: payload.urlList.length, status: response.status };
  } catch (error) {
    console.warn(
      "IndexNow submission failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return { submitted: 0 };
  }
}
