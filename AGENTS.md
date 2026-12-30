# Vidik Web App — Agent Guide

**Vidik** (vidik.si) is a Slovenian news aggregation and media bias rating platform. The repo is named `agora-web-app`; user-facing branding is always **Vidik**. UI copy and routes are in Slovenian (`lang="sl"`).

## Stack & deployment

- **React Router 7** SSR app deployed as a **Cloudflare Worker** (`workers/app.ts` via `@cloudflare/vite-plugin`).
- **PostgreSQL** accessed at runtime through **Hyperdrive** (`env.HYPERDRIVE.connectionString`). Local dev uses `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` in `.env` (append `?sslmode=require` for remote hosts).
- **KV** (`VIDIK_CACHE`) for application-level caching; **Worker Cache API** (`custom:vidik-page-cache`) for full-page HTML caching.

## Database

- Schema lives in `app/drizzle/schema.ts` and is **read-only in this repo**. The scraper repository owns migrations and schema changes.
- Sync schema from production: `pnpm run db:pull`.
- `DB_URL` (+ optional `DB_CERT`) is for **drizzle-kit only** (`db:pull`, `db:studio`). The running app never reads `DB_URL`.
- `drizzle.config.ts` parses `DB_URL` into discrete fields because passing `url` overrides SSL config.

## Caching model

Three coordinated layers — understand this before changing loaders or cache TTLs:

1. **KV cache** (`KVCache` in `app/lib/kvCache/`): precomputed article data for home and category pages. Keys are env-prefixed (`dev:`, `preview:`, `prod:`). Home/category loaders read via `kvCache.cached()` with a 10-minute TTL.
2. **`POST /api/populate-cache`**: warms KV for home + all categories (30-minute TTL) and writes `META_CACHE_KEY` with `lastUpdated`. Intended to be triggered by the scraper after new articles land. **Currently unprotected** — there is an open TODO to add auth.
3. **HTTP `Cache-Control`**: `getMaxAge()` ties browser/CDN cache lifetime to `META_CACHE_KEY.lastUpdated` so pages go stale shortly after a cache refresh.

Changing article-fetch logic usually means updating both the loader and `fetchHomeArticlesData` / `fetchCategoryArticlesData` (shared with `populate-cache`).

## Request context

`workers/app.ts` injects `AppLoadContext`: `{ cloudflare, db, kvCache, measurer }`. Loaders and actions receive these via `context`. `Measurer` adds `Server-Timing` headers for performance debugging.

## Routing & config

- Route definitions: `app/routes.ts`. Public URL segments are Slovenian (`/mediji`, `/metodologija`, `/zgodba/:storyId`, `/clanek/:articleId`). `/novo` (the old hidden story preview) 301s to `/`. `/utrinki` is an indexable reel of the same story order as `/`: listed in the sitemap, allowed by robots.txt, and absent from the nav. Its entry point is the story row at the top of `/` (`app/components/utrinki-rail.tsx`); `/utrinki?zgodba=:storyId` opens the reel on that story (pinned first, added per request on top of the cached page; canonical stays `/utrinki`). While scrolling, the reel keeps the address bar on the story on screen via `history.replaceState`, and a `?zgodba=` link previews that story's title and photo when shared. `/shranjeno` lists stories saved on the device (localStorage key `vidik.utrinki.v1.saved`, shared by the reel and `/zgodba/` through `app/hooks/use-saved-stories.ts`); it is noindexed, reads fresh data from `GET /api/shranjeno?ids=`, and `/utrinki?shranjeni=1,2,3` plays those ids as a one-page, noindexed reel. Saves never expire; the oldest drop past 100. `/dev/*` is English and internal. `/iskanje?q=` (noindexed, header search icon) is hybrid story search: full-text and `article.embedding` cosine, fused with reciprocal rank fusion and grouped into stories (`app/lib/services/search.ts`). It relies on two partial expression indexes from the agora repo (`ix_article_search_tsv_folded`, `ix_article_embedding_hnsw`, both `published_at >= 2026-09-01`, the HNSW one also `array_length(embedding, 1) = 768`); the query expressions must match them exactly. The query is embedded with OpenAI `text-embedding-3-small` at 768 dims (the scraper's model) via the `OPENAI_API_KEY` secret; without it search is full-text only. `/lokalne-volitve-2026` is a temporary page for the 2026 local elections (facts in `app/lib/elections/lokalne2026.ts`); its nav entry and home section hide themselves after `PROMOTE_UNTIL`. On `/` it is listed with the ZIURS referendum (facts in `app/lib/elections/referendumZiurs.ts`) in `app/components/volitve/civic-strip.tsx`, newest first; each item hides itself after its own promote date. The referendum panel reads live DVK figures and coverage from `GET /api/referendum` (`app/lib/services/referendum.ts`) on the client, so the cached home page never freezes them.
- **Categories**: keys live only in `app/config.ts` (`CategoryKey` / `CategoryKeyValue`). Domain configs (nav metadata, SEO, ranking priority, home side sections) must use `defineCategoryMap()` / `CategoryMap<T>` so TypeScript fails if a key is added without updating every map. Use `isCategoryKey()` for runtime checks — don't rebuild category sets ad hoc.
- Article images: `config.imagesUrl` (`https://images.vidik.si`).
- React Router route modules cannot import other route modules. Shared UI belongs in `app/components/` (e.g. `story-page.tsx` renders `/zgodba/:storyId`).

## Clustering (story vs cluster_v2)

- **Listings** (`/` and `/:category`) rank `story` + `story_article` (14-day `last_article_published_at` window, `app/lib/services/storyRanking.ts`) and link to `/zgodba/:storyId`. KV keys are `data:story:home` and `data:story:category:{category}`. `/utrinki` pages use `data:story:utrinki:v2:{category}:{page}` and the same home query (optional offset for paging). When `STORY_RANK_ORDER` is on, those keys gain a `:observed-rank` suffix.
- **Clanek pages** `/:category/clanek/:articleId` render `cluster_v2` archives outside the redirect rollout. Inside it, an indexed lookup in the scraper-owned `clanek_story_map` (or a read of that cluster's memberships on a miss) can 301 to the live `/zgodba/` survivor or a category fallback. `CLANEK_REDIRECT_PERCENT` defaults to `0`, and `CLANEK_REDIRECT_SCOPE` controls which mappings are eligible. The rollback and audit commands are in `README.md`.
- **Story pages** `/zgodba/:storyId` load `story` + `story_article`, the newest `story_summary` (LLM headline + `bullets: [{ text, article_ids }]`, append-only; parsed by `parseStoryBullets`) and the members' `social_post` rows (reddit `platform_metadata` is a JSON string inside jsonb; parsed by `parseSocialPost`).
- `/zgodba/` is indexable and the sitemap lists stories from the same 14-day window. `/sitemap-news.xml` (Google News) lists stories created in the last 48 hours. A merged story (`merged_into_story_id`, scraper-owned, not in the pulled schema) 301s to the live story that absorbed it (`app/lib/services/storyMerge.ts`), and `/zgodba/007` 301s to `/zgodba/7`. Story SEO helpers (description, primary category, related stories) live in `app/lib/seo/story.ts`; the "Več zgodb" block reads the category and home KV listings only and is dropped when they are cold.
- **"Več o tem"** beside the summary lists stories on the same topic (`app/lib/services/topicStories.ts`): the average embedding of the story's articles, searched against `ix_article_embedding_hnsw`, so the same exact-expression rule as `/iskanje` applies. Matches are cached per story in `data:story:topic:v1:{storyId}` (an hour while live, a week once archived). On a miss the loader returns a promise and the block streams in after the page. With no match, a timeout or an error the block is "Naslednja zgodba" with category stories; local databases without pgvector always take that path.
- **Stories from one outlet** have nothing to compare: `story-page.tsx` puts a `SourceCard` with the link to the article under the summary and leaves out the bias chart and the coverage timeline.
- Story ids and cluster ids are different namespaces — the same number is not the same entity.
- Stories are incremental (no `cluster_run`). Closest clocks: `story_article.assigned_at`, `story.created_at`.
- `story_article.similarity` is cosine vs `nearest_article_id` at assign time (`method` `seed` | `cosine`). `article_cluster` has no scores; live cosine is `article.embedding` (float8[]).

`ArticleType.to` is how listing cards point at `/zgodba/...`. Older cached cards without it are omitted. Changing the story URL shape requires bumping the `data:story:` keys in `app/lib/kvCache/keys.ts`.

## Dev tools

`/dev/*` uses `app/routes/dev-layout.tsx` (no site header/footer), is noindexed, and is skipped from the Worker page cache (`pathname.startsWith("/dev")` in `workers/app.ts`). English copy is allowed there. Clustering explorer: `/dev/compare-clustering`. Indexes that page needs (trigram title search, HNSW on `article.embedding`) belong in the scraper repo.

## UI conventions

- **Tailwind CSS 4** + **shadcn/ui** components in `app/components/ui/`. Add components: `pnpm dlx shadcn@latest add [name]`.
- Generic icons: `lucide-react`. Custom SVGs: use `app/components/icon.tsx` — the source SVG must have `id="icon"`. Optimize SVGs with [svgomg](https://jakearchibald.github.io/svgomg/).
- Bias ratings use `BiasRatingKey` enum (`left`, `center-left`, `center`, `center-right`, `right`). Color/label helpers: `app/utils/biasKeyToColor.ts`, `biasKeyToLabel.ts`.
- Article and story titles arrive in whatever case the source used. Wherever one is shown, capitalize it with CSS (`first-letter:uppercase`), never in JS. `::first-letter` does not apply to inline or flex containers, so wrap the text in its own block or flex-item `<span>` there.
- SEO: use `getSeoMetas()` from `app/lib/seo`. Default locale `sl-SI`, canonical base `https://vidik.si`.

## Commands

```bash
pnpm install          # install deps
pnpm dev              # dev server at http://localhost:5173
pnpm build            # production build
pnpm preview          # preview production build
pnpm typecheck        # cf-typegen + react-router typegen + tsc
pnpm lint              # oxlint
pnpm test              # vitest (app/**/*.test.ts)
pnpm run db:pull      # sync schema from production DB
pnpm run db:studio    # drizzle studio (needs DB_URL)
```

## Delivering a feature

Unless the user says otherwise, finish every feature or fix by opening a PR and giving the user its preview URL. Don't wait to be asked.

Cloudflare Workers Builds deploys each PR branch to `https://<branch>-agora-web-app.marko-gartnar777.workers.dev`, where `<branch>` is the branch name with `/` replaced by `-`. For example, `t3/update-local-elections` deploys to `t3-update-local-elections-agora-web-app…`. The build only starts after the push, so the URL returns 404 until it finishes. The exact link is in the "Workers Builds" check summary:

```bash
gh api repos/SAAADT-Developer-Studio/agora-web-app/commits/<sha>/check-runs \
  --jq '.check_runs[] | select(.name|test("Workers")) | .output.summary'
```

Link to the page the change affects, not just the root, and say whether you saw it load.

## What not to do

- Don't add migrations, edit `app/drizzle/schema.ts` by hand, or run `drizzle-kit push` — schema changes belong in the scraper repo.
- Don't assume `DB_URL` is available at runtime; only Hyperdrive connection strings are used in the Worker.
- Don't add English **product** copy unless explicitly requested — the public site is Slovenian-first. `/dev/*` is English.
