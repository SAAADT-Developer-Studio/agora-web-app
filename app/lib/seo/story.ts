import { isCategoryKey, type CategoryKeyValue } from "~/config";
import type { ArticleType } from "~/lib/services/ranking";

/** Google cuts snippets around 155–160 characters. */
const DESCRIPTION_TARGET = 155;
const DESCRIPTION_MAX = 200;

/** Cut at a word boundary and close with an ellipsis. */
export function truncateAtWord(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const base = lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut;
  return `${base.replace(/[\s,;:.–-]+$/, "")}…`;
}

/**
 * Meta description for a story: the summary bullets, joined until the
 * snippet is full, then the outlets. Falls back to the outlets alone when the
 * story has no summary yet.
 */
export function storyDescription({
  title,
  bullets,
  providers,
}: {
  title: string;
  bullets: string[];
  providers: string[];
}): string {
  // "Viri: …" / "Vir: …" sidesteps Slovenian dual and plural verb forms.
  const sources =
    providers.length === 0
      ? ""
      : providers.length === 1
        ? `Vir: ${providers[0]}.`
        : `Viri: ${providers.slice(0, 4).join(", ")}${providers.length > 4 ? " in drugi" : ""}.`;

  if (bullets.length === 0) {
    const lead =
      providers.length > 1
        ? `Primerjava poročanja medijev o temi »${title}«.`
        : `Poročanje o temi »${title}«.`;
    return truncateAtWord(
      sources ? `${lead} ${sources}` : lead,
      DESCRIPTION_MAX,
    );
  }

  let text = "";
  for (const bullet of bullets) {
    const sentence = bullet.trim().replace(/([^.!?…])$/, "$1.");
    if (!sentence) continue;
    if (text && text.length + sentence.length + 1 > DESCRIPTION_MAX) break;
    text = text ? `${text} ${sentence}` : sentence;
    if (text.length >= DESCRIPTION_TARGET) break;
  }
  if (text.length < DESCRIPTION_TARGET - 40 && sources) {
    text = `${text} ${sources}`;
  }
  return truncateAtWord(text, DESCRIPTION_MAX);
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
};

/**
 * Other stories for the "more stories" block: the cached listing order,
 * without this story, deduplicated, and only entries that link to a story.
 */
export function pickRelatedStories(
  lists: ArticleType[][],
  storyId: number,
  limit: number,
): RelatedStory[] {
  const self = `/zgodba/${storyId}`;
  const seen = new Set<string>([self]);
  const picked: RelatedStory[] = [];
  for (const list of lists) {
    for (const item of list) {
      if (picked.length >= limit) return picked;
      if (!item.to || seen.has(item.to)) continue;
      seen.add(item.to);
      const image = item.image?.src;
      const idMatch = /^\/zgodba\/(\d+)$/.exec(item.to);
      picked.push({
        to: item.to,
        storyId: idMatch ? Number(idMatch[1]) : null,
        title: item.title,
        // The hero falls back to a bundled asset; only real photos are worth a thumbnail.
        image: image && /^https?:\/\//.test(image) ? image : null,
        numberOfArticles: item.numberOfArticles,
        providerCount: item.providerKeys.length,
        lastPublishedAt: item.lastPublishedAt ?? null,
      });
    }
  }
  return picked;
}

/** Absolute http(s) image URLs only: crawlers ignore bundled asset paths and data URIs. */
export function absoluteImages(urls: Array<string | null | undefined>) {
  return [
    ...new Set(urls.filter((u): u is string => !!u && /^https?:\/\//.test(u))),
  ];
}
