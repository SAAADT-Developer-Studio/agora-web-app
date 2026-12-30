import { isCategoryKey, type CategoryKeyValue } from "~/config";
import type { ArticleType } from "~/lib/services/ranking";

/** Google cuts snippets around 155–160 characters. */
const DESCRIPTION_TARGET = 155;
const DESCRIPTION_MAX = 200;

/** Invisible formatting characters scraped headlines occasionally carry. */
const INVISIBLE_CHARS = /[\u200B-\u200D\uFEFF\u00AD]/g;

/**
 * Strip invisible zero-width characters, decode common HTML entities, and
 * collapse whitespace for metadata, sitemaps, and structured data. Does not
 * change letter case.
 */
export function cleanSeoText(text: string): string {
  return text
    .replace(INVISIBLE_CHARS, "")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** Cut at a word boundary and close with an ellipsis. */
export function truncateAtWord(text: string, max: number): string {
  const clean = cleanSeoText(text);
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const base = lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut;
  return `${base.replace(/[\s,;:.–-]+$/, "")}…`;
}

function joinSnippets(
  snippets: readonly string[],
  sources: string,
): string | null {
  let text = "";
  for (const raw of snippets) {
    const cleaned = cleanSeoText(raw);
    if (!cleaned) continue;
    const sentence = cleaned.replace(/([^.!?…])$/, "$1.");
    if (text && text.length + sentence.length + 1 > DESCRIPTION_MAX) {
      // Only stop early if we already filled a meaningful snippet; otherwise
      // include the next sentence and let word-boundary truncation trim it.
      if (text.length >= DESCRIPTION_TARGET) break;
      text = `${text} ${sentence}`;
      break;
    }
    text = text ? `${text} ${sentence}` : sentence;
    if (text.length >= DESCRIPTION_TARGET) break;
  }
  if (!text) return null;
  if (text.length < DESCRIPTION_TARGET - 40 && sources) {
    text = `${text} ${sources}`;
  }
  return truncateAtWord(text, DESCRIPTION_MAX);
}

/**
 * Meta description for a story: the summary bullets, joined until the snippet
 * is full, then the outlets. Falls back to member article summaries before the
 * generic title-and-outlets template.
 */
export function storyDescription({
  title,
  bullets,
  articleSummaries = [],
  providers,
}: {
  title: string;
  bullets: string[];
  articleSummaries?: Array<string | null | undefined>;
  providers: string[];
}): string {
  const cleanTitle = cleanSeoText(title);
  // "Viri: …" / "Vir: …" sidesteps Slovenian dual and plural verb forms.
  const sources =
    providers.length === 0
      ? ""
      : providers.length === 1
        ? `Vir: ${providers[0]}.`
        : `Viri: ${providers.slice(0, 4).join(", ")}${providers.length > 4 ? " in drugi" : ""}.`;

  const fromBullets = joinSnippets(bullets, sources);
  if (fromBullets) return fromBullets;

  const nonEmptySummaries = articleSummaries.filter(
    (s): s is string => typeof s === "string" && cleanSeoText(s).length > 0,
  );
  const fromArticles = joinSnippets(nonEmptySummaries, sources);
  if (fromArticles) return fromArticles;

  const lead =
    providers.length > 1
      ? `Primerjava poročanja medijev o temi »${cleanTitle}«.`
      : `Poročanje o temi »${cleanTitle}«.`;
  return truncateAtWord(
    sources ? `${lead} ${sources}` : lead,
    DESCRIPTION_MAX,
  );
}

/**
 * Plain-text body for `NewsArticle.articleBody`: story bullets when present,
 * otherwise up to 3 unique article summaries so single-source and older
 * stories still give search engines and AI answers real substance.
 */
export function storyArticleBody({
  bullets,
  articleSummaries = [],
}: {
  bullets: string[];
  articleSummaries?: Array<string | null | undefined>;
}): string | undefined {
  const cleanBullets = bullets.map(cleanSeoText).filter(Boolean);
  if (cleanBullets.length > 0) return cleanBullets.join("\n");

  const uniqueSummaries: string[] = [];
  const seen = new Set<string>();
  for (const raw of articleSummaries) {
    if (!raw) continue;
    const cleaned = cleanSeoText(raw);
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    uniqueSummaries.push(cleaned);
    if (uniqueSummaries.length >= 3) break;
  }
  return uniqueSummaries.length > 0 ? uniqueSummaries.join("\n") : undefined;
}

/**
 * Pick up to `limit` representative articles for JSON-LD `citation[]`:
 * one newest article per unique publisher first, then newest remaining.
 * Prevents mega-stories from bloating structured data past crawler limits.
 */
export function selectRepresentativeSources<
  T extends { newsProviderKey: string },
>(articles: readonly T[], limit = 20): T[] {
  if (articles.length <= limit) return [...articles];
  const picked: T[] = [];
  const seenProviders = new Set<string>();
  const deferred: T[] = [];
  for (const article of articles) {
    if (!seenProviders.has(article.newsProviderKey)) {
      seenProviders.add(article.newsProviderKey);
      picked.push(article);
      if (picked.length >= limit) return picked;
    } else {
      deferred.push(article);
    }
  }
  for (const article of deferred) {
    if (picked.length >= limit) break;
    picked.push(article);
  }
  return picked;
}

/**
 * Cap the articles hydrated for a mega-story page while preserving every
 * article referenced by a summary bullet anchor (`#article-<id>`).
 */
export function capStoryArticles<T extends { id: number }>(
  articles: readonly T[],
  keepIds: ReadonlySet<number>,
  limit = 60,
): T[] {
  if (articles.length <= limit) return [...articles];
  const head = articles.slice(0, limit);
  const included = new Set(head.map((a) => a.id));
  const extra = articles
    .slice(limit)
    .filter((a) => keepIds.has(a.id) && !included.has(a.id));
  return [...head, ...extra];
}

/**
 * Natural-language Slovenian summary of how outlets across the bias spectrum
 * covered a story. Gives multi-source story pages unique, indexable analysis.
 */
export function coverageVerdict(input: {
  leftPercent: number;
  centerPercent: number;
  rightPercent: number;
  ratedCount: number;
  providerCount: number;
  providerNames: readonly string[];
}): string | null {
  if (input.providerCount < 2 || input.ratedCount < 2) return null;

  const { leftPercent, centerPercent, rightPercent, providerCount } = input;
  const sampleNames = input.providerNames.slice(0, 4);
  const outletsSuffix =
    sampleNames.length > 0
      ? ` (${sampleNames.join(", ")}${input.providerNames.length > 4 ? " in drugi" : ""})`
      : "";

  if (leftPercent >= 65 && rightPercent === 0) {
    return `Spregledano na desni: od ${providerCount} medijev o zgodbi poroča ${leftPercent} % levih, desni mediji pa je niso pokrili${outletsSuffix}.`;
  }
  if (rightPercent >= 65 && leftPercent === 0) {
    return `Spregledano na levi: od ${providerCount} medijev o zgodbi poroča ${rightPercent} % desnih, levi mediji pa je niso pokrili${outletsSuffix}.`;
  }

  const parts: string[] = [];
  if (leftPercent > 0) parts.push(`${leftPercent} % levih`);
  if (centerPercent > 0) parts.push(`${centerPercent} % sredinskih`);
  if (rightPercent > 0) parts.push(`${rightPercent} % desnih`);

  if (parts.length === 0) return null;
  const joined =
    parts.length === 1
      ? parts[0]
      : `${parts.slice(0, -1).join(", ")} in ${parts.at(-1)}`;
  return `O zgodbi poroča ${providerCount} medijev: ${joined}${outletsSuffix}.`;
}

/**
 * The category most member articles list first. Ties go to the newest
 * article's category (members arrive newest first).
 */
export function primaryStoryCategory(
  members: Array<{ categories: string[] | null }>,
): CategoryKeyValue | null {
  const counts = new Map<CategoryKeyValue, number>();
  for (const { categories } of members) {
    const first = categories?.find(isCategoryKey);
    if (first) counts.set(first, (counts.get(first) ?? 0) + 1);
  }
  let best: CategoryKeyValue | null = null;
  for (const [key, count] of counts) {
    if (best === null || count > counts.get(best)!) best = key;
  }
  return best;
}

export type RelatedStory = {
  to: string;
  /** Parsed from `to`; opens the Utrinki reel on this story. */
  storyId: number | null;
  title: string;
  image: string | null;
  numberOfArticles: number;
  providerCount: number;
  lastPublishedAt: string | null;
  /** Cosine similarity (0–1). Only on same-topic matches, see `topicStories.ts`. */
  similarity?: number;
};

/**
 * Other stories for the "more stories" block: the cached listing order,
 * without this story, deduplicated, and only entries that link to a story.
 *
 * When `diversify` is true, rotates the top window deterministically by
 * `storyId` so adjacent stories in a category do not ping-pong readers back
 * and forth between the same two pages.
 */
export function pickRelatedStories(
  lists: ArticleType[][],
  storyId: number,
  limit: number,
  options?: { diversify?: boolean },
): RelatedStory[] {
  const self = `/zgodba/${storyId}`;
  const seen = new Set<string>([self]);
  const poolCap = options?.diversify ? limit + 6 : limit;
  const pool: RelatedStory[] = [];
  for (const list of lists) {
    for (const item of list) {
      if (pool.length >= poolCap) break;
      if (!item.to || seen.has(item.to)) continue;
      seen.add(item.to);
      const image = item.image?.src;
      const idMatch = /^\/zgodba\/(\d+)$/.exec(item.to);
      pool.push({
        to: item.to,
        storyId: idMatch ? Number(idMatch[1]) : null,
        title: cleanSeoText(item.title),
        // The hero falls back to a bundled asset; only real photos are worth a thumbnail.
        image: image && /^https?:\/\//.test(image) ? image : null,
        numberOfArticles: item.numberOfArticles,
        providerCount: item.providerKeys.length,
        lastPublishedAt: item.lastPublishedAt ?? null,
      });
    }
    if (pool.length >= poolCap) break;
  }

  if (!options?.diversify || pool.length <= 3) {
    return pool.slice(0, limit);
  }

  // Rotate only the top window (up to 6 fresh stories) deterministically by
  // storyId so SSR stays stable while breaking A <-> B click loops.
  const windowSize = Math.min(pool.length, 6);
  const shift = Math.abs(storyId) % windowSize;
  const rotatedHead = [
    ...pool.slice(shift, windowSize),
    ...pool.slice(0, shift),
  ];
  return [...rotatedHead, ...pool.slice(windowSize)].slice(0, limit);
}

/** Absolute http(s) image URLs only: crawlers ignore bundled asset paths and data URIs. */
export function absoluteImages(urls: Array<string | null | undefined>) {
  return [
    ...new Set(urls.filter((u): u is string => !!u && /^https?:\/\//.test(u))),
  ];
}
