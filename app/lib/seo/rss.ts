import { escapeXml } from "~/lib/seo/sitemap";
import { cleanSeoText } from "~/lib/seo/story";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "~/lib/seo/constants";
import type { ArticleType } from "~/lib/services/ranking";
import { articlesLabel, categoryLabel, sourcesLabel } from "~/components/story-meta";

export type RssFeedItem = {
  link: string;
  guid: string;
  title: string;
  description: string;
  pubDate: Date;
  categories: string[];
  imageUrl: string | null;
};

/**
 * Convert deduplicated ranked `ArticleType` cards into RSS items.
 * Keeps only live `/zgodba/` items with a valid URL.
 */
export function buildRssItems(
  lists: readonly ArticleType[][],
  limit = 40,
): RssFeedItem[] {
  const seen = new Set<string>();
  const items: RssFeedItem[] = [];

  for (const list of lists) {
    for (const article of list) {
      if (items.length >= limit) return items;
      if (!article.to || !article.to.startsWith("/zgodba/")) continue;
      if (seen.has(article.to)) continue;
      seen.add(article.to);

      const link = new URL(article.to, SITE_URL).href;
      const title = cleanSeoText(article.title);
      if (!title) continue;

      const { leftPercent, centerPercent, rightPercent, totalCount } =
        article.biasDistribution;
      const biasNote =
        totalCount > 0
          ? ` Porazdelitev medijev: leva ${leftPercent} %, center ${centerPercent} %, desna ${rightPercent} %.`
          : "";
      const description = `Primerjava poročanja: ${articlesLabel(article.numberOfArticles)}, ${sourcesLabel(article.providerKeys.length)}.${biasNote}`;

      const image = article.image?.src;
      const imageUrl =
        image && /^https?:\/\//.test(image) ? image : null;

      const parsedDate = article.lastPublishedAt
        ? Date.parse(article.lastPublishedAt)
        : Number.NaN;
      const pubDate = Number.isFinite(parsedDate)
        ? new Date(parsedDate)
        : new Date();

      items.push({
        link,
        guid: link,
        title,
        description,
        pubDate,
        categories: article.tags.slice(0, 3).map(categoryLabel),
        imageUrl,
      });
    }
  }
  return items;
}

/** Valid RSS 2.0 XML with Atom self-link and Media RSS images (Google Discover / RSS readers). */
export function rssFeedXml({
  title = `${SITE_NAME} — Slovenske novice iz vseh vidikov`,
  description = SITE_DESCRIPTION,
  feedUrl = `${SITE_URL}/rss.xml`,
  siteUrl = SITE_URL,
  lastBuildDate = new Date(),
  items,
}: {
  title?: string;
  description?: string;
  feedUrl?: string;
  siteUrl?: string;
  lastBuildDate?: Date;
  items: readonly RssFeedItem[];
}) {
  const itemXml = items
    .map((item) => {
      const cats = item.categories
        .map((c) => `<category>${escapeXml(c)}</category>`)
        .join("");
      const media = item.imageUrl
        ? `<media:content url="${escapeXml(item.imageUrl)}" medium="image"/>`
        : "";
      return `<item><title>${escapeXml(item.title)}</title><link>${escapeXml(item.link)}</link><guid isPermaLink="true">${escapeXml(item.guid)}</guid><description>${escapeXml(item.description)}</description><pubDate>${item.pubDate.toUTCString()}</pubDate>${cats}${media}</item>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>${escapeXml(title)}</title><link>${escapeXml(siteUrl)}</link><description>${escapeXml(description)}</description><language>sl</language><lastBuildDate>${lastBuildDate.toUTCString()}</lastBuildDate><atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml"/>${itemXml}</channel></rss>`;
}
