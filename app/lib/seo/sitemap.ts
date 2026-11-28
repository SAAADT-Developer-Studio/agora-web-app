interface SiteURL {
  loc: URL;
  lastmod?: Date;
  priority?: number;
}

export function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export class Sitemap {
  urls = new Set<SiteURL>();

  append(
    loc: URL,
    { lastmod, priority }: { lastmod?: Date; priority?: number } = {},
  ) {
    this.urls.add({ loc, lastmod, priority });
  }

  get size() {
    return this.urls.size;
  }

  toString() {
    const entries = [...this.urls]
      .map((url) => {
        const parts = [`<loc>${escapeXml(url.loc.toString())}</loc>`];
        if (url.lastmod) {
          parts.push(`<lastmod>${url.lastmod.toISOString()}</lastmod>`);
        }
        if (url.priority !== undefined) {
          parts.push(`<priority>${url.priority.toFixed(1)}</priority>`);
        }
        return `<url>${parts.join("")}</url>`;
      })
      .join("");

    return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</urlset>`;
  }
}

export type NewsSitemapEntry = {
  loc: URL;
  title: string;
  publicationDate: Date;
};

/**
 * Google News sitemap: pages first published in the last two days, at most
 * 1000. https://developers.google.com/search/docs/crawling-indexing/sitemaps/news-sitemap
 */
export function newsSitemapXml(
  entries: NewsSitemapEntry[],
  publication: { name: string; language: string },
) {
  const name = escapeXml(publication.name);
  const language = escapeXml(publication.language);
  const urls = entries
    .map(
      (entry) =>
        `<url><loc>${escapeXml(entry.loc.toString())}</loc><news:news><news:publication><news:name>${name}</news:name><news:language>${language}</news:language></news:publication><news:publication_date>${entry.publicationDate.toISOString()}</news:publication_date><news:title>${escapeXml(entry.title)}</news:title></news:news></url>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${urls}</urlset>`;
}
