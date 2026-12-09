import type { Route } from "./+types/search-semantic";
import { getAppContext } from "~/lib/appContext";
import {
  getOrComputeQueryEmbedding,
  hashSearchQuery,
  normalizeSearchQuery,
  SEARCH_QUERY_MAX,
  searchSemanticStories,
  searchWords,
  type SearchResult,
} from "~/lib/services/search";

const EMBED_TIMEOUT_MS = 1800;
const SORT_PARAM = "razvrsti";
const SORT_NEWEST = "najnovejse";

function parseExcludeIds(raw: string | null): number[] {
  if (!raw) return [];
  const ids: number[] = [];
  for (const part of raw.split(",")) {
    if (!/^\d+$/.test(part)) continue;
    const id = Number(part);
    if (Number.isSafeInteger(id) && id > 0) ids.push(id);
    if (ids.length >= 24) break;
  }
  return ids;
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const params = new URL(request.url).searchParams;
  const query = (params.get("q") ?? "").trim().slice(0, SEARCH_QUERY_MAX);
  const newest = params.get(SORT_PARAM) === SORT_NEWEST;
  const excludeIds = parseExcludeIds(params.get("izkljuci"));
  const cached = { "Cache-Control": "public, max-age=300, s-maxage=1800" };

  if (searchWords(query).length === 0) {
    return Response.json({ results: [] as SearchResult[] }, { headers: cached });
  }

  const { db, kvCache, measurer, cloudflare } = getAppContext(context);
  const apiKey = cloudflare.env.OPENAI_API_KEY;
  if (!apiKey) {
    return Response.json({ results: [] as SearchResult[] }, { headers: cached });
  }

  try {
    const normalized = normalizeSearchQuery(query);
    const queryHash = await hashSearchQuery(normalized);
    const embedding = await measurer.time("embedQuery", () =>
      getOrComputeQueryEmbedding(
        normalized,
        queryHash,
        apiKey,
        kvCache,
        AbortSignal.timeout(EMBED_TIMEOUT_MS),
      ),
    );
    const results = await measurer.time("searchSemantic", () =>
      searchSemanticStories(db, embedding, excludeIds, newest),
    );
    return Response.json(
      { results },
      { headers: measurer.appendServerTimingHeaders(new Headers(cached)) },
    );
  } catch (error) {
    console.error("semantic search failed", error);
    return Response.json(
      { results: [] as SearchResult[] },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}
