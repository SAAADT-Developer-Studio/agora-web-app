# Vidik Web App

News article aggregation and bias rating platform.

## This project is built with React Router

- 📖 [React Router docs](https://reactrouter.com/)

### Installation

Install the dependencies:

```bash
pnpm install
```

### Development

Start the development server with HMR:

```bash
pnpm run dev
```

Your application will be available at `http://localhost:5173`.

## Previewing the Production Build

Preview the production build locally:

```bash
pnpm run preview
```

## Building for Production

Create a production build:

```bash
pnpm run build
```

## Styling

- [Tailwind CSS](https://tailwindcss.com/)
- [ShadcnUI](https://ui.shadcn.com/)

## Icons

Use [Lucide Icons](https://lucide.dev/icons/) via lucide-react for generic icons.

Use the [Icon](/app/components/icon.tsx) if you want to display a custom svg. The svg component need and id="icon" property to work.
Use [svg optimizer](https://jakearchibald.github.io/svgomg/) to optimize svgs.

## Components

Use the shadcn cli to add a component to the repo in the **/app/components/ui** directory.

```bash
pnpm dlx shadcn@latest add [component_name]
```

## Database setup

The source of the database schema is in the scraper repository, and the schema in this repo should be kept read only.
Sync the production database schema with /app/drizzle/schema.ts with this command:

```bash
pnpm run db:pull
```

### Local development

Set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` in `.env` to your database URL with `?sslmode=require`. See the [Hyperdrive local development docs](https://developers.cloudflare.com/hyperdrive/configuration/local-development/).

## Legacy article redirects

`CLANEK_REDIRECT_PERCENT` in `wrangler.jsonc` selects the percentage of legacy keys in the rollout. The app uses `0` when the setting is absent. Increase it in approved steps to include more keys. Every key stays in the same percentage cohort across requests. `CLANEK_REDIRECT_SCOPE` controls the eligible mappings.

- `one_story` includes clusters whose articles point to a single story.
- `matched` also includes clusters split across several stories.
- `all` includes category or homepage redirects for clusters without a live story.

Before enabling a cohort, verify that the Hyperdrive database role can read `clanek_story_map` and spot-check the selected destinations. Missing legacy clusters still return 404. A failed lookup serves the legacy page with a short cache lifetime. Setting the percentage back to `0` rolls back the redirects. The Worker page cache keys legacy responses by rollout settings, and issued redirects have a five-minute HTTP cache lifetime.

Audit the Search Console export (`url,status` in the first two columns) or a file with one URL per line against production or a preview. The audit reports a row for each URL and exits with an error for unexpected statuses, loops, chains, or non-200 redirect targets.

```bash
node scripts/audit-clanek-urls.mjs path/to/clanek-urls.csv
node scripts/audit-clanek-urls.mjs path/to/clanek-urls.csv https://your-preview-url
```

## Publisher referrals

`outbound_article_click` tracks publisher article clicks with `outlet_key`, `article_id`, `article_url`, and `source` (`story`, `utrinki`, `legacy_article`, or `local_elections`). Publisher links include `utm_source=vidik` and `utm_medium=referral`.

For outreach, replace `delo` with the publisher's outlet key and run the query in the SQL editor. It returns the outlet's total clicks over the last 30 days alongside its ten most-clicked articles. [PostHog SQL editor](https://posthog.com/docs/data-warehouse/sql)

```sql
SELECT
  article_id,
  article_url,
  article_clicks,
  sum(article_clicks) OVER () AS outlet_clicks
FROM (
  SELECT
    properties.article_id AS article_id,
    argMax(properties.article_url, timestamp) AS article_url,
    count() AS article_clicks
  FROM events
  WHERE event = 'outbound_article_click'
    AND properties.outlet_key = 'delo'
    AND properties.$host = 'vidik.si'
    AND timestamp >= now() - INTERVAL 30 DAY
    AND timestamp <= now()
  GROUP BY article_id
)
ORDER BY article_clicks DESC, article_id
LIMIT 10
```
