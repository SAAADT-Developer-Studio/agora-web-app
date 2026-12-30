import type { Route } from "./+types/story";
import { ErrorComponent } from "~/components/error-component";
import {
  breadcrumbJsonLd,
  CATEGORY_SEO,
  getSeoMetas,
  newsArticleJsonLd,
  SITE_URL,
} from "~/lib/seo";
import {
  absoluteImages,
  capStoryArticles,
  cleanSeoText,
  pickRelatedStories,
  primaryStoryCategory,
  selectRepresentativeSources,
  storyArticleBody,
  storyDescription,
  type RelatedStory,
} from "~/lib/seo/story";
import { getAppContext } from "~/lib/appContext";
import { extractCarouselImages } from "~/utils/extractHeroImage";
import { getBiasDistribution } from "~/utils/getBiasDistribution";
import { collectSocialMentions } from "~/utils/socialPost";
import { parseStoryBullets } from "~/utils/storySummary";
import StoryPage, { type StoryPageData } from "~/components/story-page";
import { clanekCacheControl, INT4_MAX } from "~/lib/articleClusterLookup";
import { STORY_WINDOW_DAYS } from "~/lib/services/storyRanking";
import { resolveMergedStoryId } from "~/lib/services/storyMerge";
import { fetchTopicStories } from "~/lib/services/topicStories";
import type { ArticleType } from "~/lib/services/ranking";
import {
  getCategoryCacheKey,
  homeCacheKey,
  topicStoriesCacheKey,
} from "~/lib/kvCache/keys";
import { storyRankOrderFromEnv } from "~/lib/storyRankOrder";
import { config } from "~/config";
import { data, redirect } from "react-router";

/** A story whose newest article is younger than this reads as developing. */
const DEVELOPING_WINDOW_MS = 3 * 60 * 60 * 1000;

const STORY_WINDOW_MS = STORY_WINDOW_DAYS * 24 * 60 * 60 * 1000;

/** Fresh stories from the category and home lists: "Več zgodb" under the
 * coverage, and "Naslednja zgodba" when no story shares this one's topic. */
const RELATED_STORIES = 9;

/** How long "Več o tem" is kept. A live story looks for follow-ups hourly; an
 * archived one is past the window where new stories would outrank its matches. */
const TOPIC_TTL_SECONDS = 60 * 60;
const TOPIC_TTL_ARCHIVED_SECONDS = 7 * 24 * 60 * 60;

/** Cap rendered articles on mega-stories so HTML stays well under Googlebot's 2 MB cutoff. */
const MAX_RENDERED_ARTICLES = 60;

/** Cap JSON-LD citations so mega-stories stay lean. */
const MAX_JSONLD_CITATIONS = 20;

/**
 * 301 to a story's own URL, keeping the query string (campaign tags on shared
 * links). Short-lived at first: the Worker page cache keeps redirects for
 * their max-age, so a wrong one washes out quickly.
 */
function storyRedirect(storyId: number, search: string) {
  return redirect(`/zgodba/${storyId}${search}`, {
    status: 301,
    headers: { "Cache-Control": "public, max-age=300, s-maxage=300" },
  });
}

/** Same policy as clanek: live pages for 10 seconds, archives for an hour. */
export function headers({ loaderHeaders }: Route.HeadersArgs) {
  if (loaderHeaders.has("Cache-Control")) return loaderHeaders;
  return { "Cache-Control": clanekCacheControl(false) };
}

export function meta({ loaderData, location }: Route.MetaArgs) {
  if (!loaderData?.story) {
    return getSeoMetas({
      title: "Zgodba ni najdena | Vidik",
      description: "Oprostite, iskana zgodba ni bila najdena.",
      pathname: location.pathname,
      noindex: true,
      includeSiteSchema: false,
    });
  }

  const { story, articles, uniqueCategories, primaryCategory, images } =
    loaderData;
  const title = cleanSeoText(story.title);
  // Canonical is the bare story path: query strings and trailing slashes
  // collapse onto one URL.
  const pathname = `/zgodba/${story.id}`;
  const pageUrl = new URL(pathname, SITE_URL).href;
  const providers = (loaderData.allProviders ?? []).length
    ? loaderData.allProviders.map((p) => p.name)
    : Array.from(
        new Map(
          articles.map((a) => [a.newsProviderKey, a.newsProvider.name]),
        ).values(),
      );
  const bulletTexts = story.bullets.map((b) => b.text);
  const articleSummaries = articles.map((a) => a.summary);
  const description = storyDescription({
    title,
    bullets: bulletTexts,
    articleSummaries,
    providers,
  });
  const articleBody = storyArticleBody({
    bullets: bulletTexts,
    articleSummaries,
  });
  const sectionName = primaryCategory?.name;
  const representativeSources = selectRepresentativeSources(
    articles,
    MAX_JSONLD_CITATIONS,
  );

  return getSeoMetas({
    title: `${title} | Vidik`,
    description,
    image: images[0],
    pathname,
    keywords: [...uniqueCategories, ...providers.slice(0, 5), "vidik"].join(
      ", ",
    ),
    ogType: "article",
    publishedTime: story.publishedAt,
    modifiedTime: story.modifiedAt,
    section: sectionName,
    authors: providers,
    jsonLd: [
      newsArticleJsonLd({
        headline: title,
        description,
        images,
        url: pageUrl,
        datePublished: story.publishedAt,
        dateModified: story.modifiedAt,
        keywords: uniqueCategories,
        section: sectionName,
        articleBody,
        sources: representativeSources.map((a) => ({
          title: a.title,
          url: a.url,
          publishedAt: new Date(a.publishedAt).toISOString(),
          providerName: a.newsProvider.name,
          providerUrl: a.newsProvider.url,
        })),
      }),
      breadcrumbJsonLd([
        { name: "Domov", path: "/" },
        ...(primaryCategory
          ? [{ name: primaryCategory.name, path: primaryCategory.path }]
          : []),
        { name: title, path: pathname },
      ]),
    ],
  });
}

export async function loader({ params, context, request }: Route.LoaderArgs) {
  const rawId = params.storyId;
  if (!rawId || !/^\d+$/.test(rawId)) {
    throw new Response("Story Not Found", { status: 404 });
  }
  const storyId = Number.parseInt(rawId, 10);
  const { search } = new URL(request.url);
  // Beyond int4 the id query would error; no story can have that id.
  if (storyId > INT4_MAX) {
    throw new Response("Story Not Found", { status: 404 });
  }
  // `/zgodba/007` is the same story as `/zgodba/7`: one URL per story.
  if (rawId !== String(storyId)) {
    throw storyRedirect(storyId, search);
  }

  const { db, kvCache, measurer, cloudflare } = getAppContext(context);

  const story = await measurer.time("fetchStoryData", () =>
    db.query.story.findFirst({
      where: (s, { eq }) => eq(s.id, storyId),
      columns: {
        id: true,
        title: true,
        lastArticlePublishedAt: true,
        createdAt: true,
      },
      with: {
        storySummaries: {
          columns: { title: true, bullets: true, createdAt: true },
          orderBy: (s, { desc }) => [desc(s.id)],
          limit: 1,
        },
        storyArticles: {
          columns: {},
          with: {
            article_articleId: {
              columns: {
                id: true,
                title: true,
                url: true,
                publishedAt: true,
                summary: true,
                categories: true,
                newsProviderKey: true,
                imageUrls: true,
                author: true,
                isPaywalled: true,
              },
              with: {
                newsProvider: true,
                articleSocialPosts: {
                  columns: {},
                  with: {
                    socialPost: {
                      columns: {
                        id: true,
                        platform: true,
                        url: true,
                        postedAt: true,
                        platformMetadata: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    }),
  );

  if (!story || story.storyArticles.length === 0) {
    // A merged story keeps its row but loses its members. Its URL may be
    // indexed or linked, so send it to the story that absorbed it. Only this
    // branch pays for the lookup.
    const mergedInto = await measurer.time("resolveMergedStory", () =>
      resolveMergedStoryId(db, storyId),
    );
    if (mergedInto != null) throw storyRedirect(mergedInto, search);
    throw new Response("Story Not Found", { status: 404 });
  }

  const members = story.storyArticles.map((sa) => sa.article_articleId);
  members.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  // Members without the relations the page doesn't render; scraped titles
  // can still carry escaped quotes or zero-width characters.
  const allArticles = members.map(
    ({ articleSocialPosts: _, categories: __, ...article }) => ({
      ...article,
      title: cleanSeoText(article.title),
    }),
  );
  const summary = story.storySummaries.at(0);
  const bullets = parseStoryBullets(
    summary?.bullets,
    new Set(members.map((a) => a.id)),
  );
  const bulletArticleIds = new Set(bullets.flatMap((b) => b.articleIds));
  const articles = capStoryArticles(
    allArticles,
    bulletArticleIds,
    MAX_RENDERED_ARTICLES,
  );
  const biasDistribution = getBiasDistribution(members);
  const providerCounts = new Map<
    string,
    (typeof allArticles)[number]["newsProvider"] & { articleCount: number }
  >();
  for (const article of allArticles) {
    const existing = providerCounts.get(article.newsProviderKey);
    if (existing) existing.articleCount += 1;
    else
      providerCounts.set(article.newsProviderKey, {
        ...article.newsProvider,
        articleCount: 1,
      });
  }
  const allProviders = [...providerCounts.values()].sort(
    (a, b) => b.articleCount - a.articleCount || a.rank - b.rank,
  );

  const times = members.map((a) => Date.parse(a.publishedAt));
  const newest = Math.max(...times);
  const oldest = Math.min(...times);
  const published = Date.parse(story.createdAt);
  const primaryCategory = primaryStoryCategory(members);

  // Out of the listing window: the story takes no new articles and is
  // cached like an archived clanek.
  const archived =
    Date.now() - Date.parse(story.lastArticlePublishedAt) > STORY_WINDOW_MS;

  // Internal links to other live stories. Read from the listing caches only:
  // a cold cache drops the block rather than slowing the story down.
  const storyRankOrder = storyRankOrderFromEnv(cloudflare.env);
  const topicKey = topicStoriesCacheKey(story.id);
  const [categoryList, homeData, cachedTopicStories] = await measurer.time(
    "relatedStories",
    () =>
      Promise.all([
        primaryCategory
          ? kvCache
              .get<
                ArticleType[]
              >(getCategoryCacheKey(primaryCategory, storyRankOrder))
              .catch(() => null)
          : Promise.resolve(null),
        kvCache
          .get<{ home?: ArticleType[] }>(homeCacheKey(storyRankOrder))
          .catch(() => null),
        kvCache.get<RelatedStory[]>(topicKey).catch(() => null),
      ]),
  );
  const related = pickRelatedStories(
    [categoryList ?? [], homeData?.home ?? []],
    story.id,
    RELATED_STORIES,
    { diversify: true },
  );
  // Streamed on a cache miss: a cold vector search can take a second, far
  // longer than the rest of the page. Without it the category list steps in.
  const topicStories =
    cachedTopicStories ??
    fetchTopicStories(db, story.id)
      .then((stories) => {
        kvCache.putDeferred(topicKey, stories, {
          expirationTtl: archived
            ? TOPIC_TTL_ARCHIVED_SECONDS
            : TOPIC_TTL_SECONDS,
        });
        return stories;
      })
      .catch((error: unknown): RelatedStory[] => {
        console.error("Topic stories failed", error);
        return [];
      });

  // A rewritten summary changes the page even without a new article.
  const modifiedAt = Math.max(
    published,
    newest,
    summary ? Date.parse(summary.createdAt) : 0,
  );

  return data(
    {
      story: {
        id: story.id,
        title: cleanSeoText(summary?.title ?? story.title),
        bullets,
        isDeveloping: Date.now() - newest < DEVELOPING_WINDOW_MS,
        publishedAt: new Date(published).toISOString(),
        modifiedAt: new Date(modifiedAt).toISOString(),
      },
      articles,
      totalArticleCount: members.length,
      oldestArticleAt: new Date(oldest).toISOString(),
      newestArticleAt: new Date(newest).toISOString(),
      biasDistribution,
      allProviders,
      mentions: collectSocialMentions(members),
      uniqueCategories: Array.from(
        new Set(members.flatMap((a) => a.categories || [])),
      ),
      primaryCategory: primaryCategory
        ? {
            key: primaryCategory,
            name: CATEGORY_SEO[primaryCategory].title.replace(" | Vidik", ""),
            path: config.categories.find((c) => c.key === primaryCategory)!
              .path,
          }
        : null,
      images: absoluteImages(extractCarouselImages(allArticles, 3)),
      related,
      topicStories,
    } satisfies StoryPageData,
    { headers: { "Cache-Control": clanekCacheControl(archived) } },
  );
}

export default function StoryRoute({ loaderData }: Route.ComponentProps) {
  // Keyed so the next story starts fresh: its streamed blocks show their
  // placeholder instead of holding the navigation back, and the bias filter
  // resets.
  return <StoryPage key={loaderData.story.id} data={loaderData} />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return <ErrorComponent error={error} />;
}
