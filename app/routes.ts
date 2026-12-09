import {
  type RouteConfig,
  index,
  layout,
  prefix,
  route,
} from "@react-router/dev/routes";

export default [
  layout("./routes/layout.tsx", [
    index("./routes/home.tsx"),
    route("kontakt", "./routes/contact.tsx"),
    route("politika-zasebnosti", "./routes/privacy-policy.tsx"),
    route("metodologija", "./routes/bias-methodology.tsx"),
    route("mediji", "./routes/providers.tsx"),
    route("medij/:providerKey", "./routes/provider.tsx"),
    route("spregledano", "./routes/blindspots.tsx"),
    route("lokalne-volitve-2026", "./routes/lokalne-volitve-2026.tsx"),
    route("novo", "./routes/novo.tsx"),
    route("zgodba/:storyId", "./routes/story.tsx"),
    route("shranjeno", "./routes/saved.tsx"),
    route("iskanje", "./routes/search.tsx"),
    ...prefix(":category", [
      index("./routes/category.tsx"),
      route("clanek/:articleId", "./routes/article.tsx"),
    ]),
  ]),
  route("utrinki", "./routes/utrinki.tsx"),
  route("dev", "./routes/dev-layout.tsx", [
    route("compare-clustering", "./routes/dev/compare-clustering.tsx"),
  ]),
  ...prefix("api", [
    route("category/:category", "./routes/api/category.ts"),
    route("utrinki", "./routes/api/utrinki.ts"),
    route("utrinki/vsecki/:storyId", "./routes/api/utrinki-likes.ts"),
    route("shranjeno", "./routes/api/saved-stories.ts"),
    route("iskanje-pomen", "./routes/api/search-semantic.ts"),
    route("referendum", "./routes/api/referendum.ts"),
    route("populate-cache", "./routes/api/populate-cache.ts"),
    route("votes", "./routes/api/post-vote.ts"),
    route("votes/:providerKey/:userId", "./routes/api/get-vote.ts"),
    route(
      "provider-suggestions/:providerKey/:userId",
      "./routes/api/get-provider-suggestions.ts",
    ),
  ]),
  route("sitemap.xml", "./routes/sitemap.ts"),
  route("sitemap-news.xml", "./routes/sitemap-news.ts"),
  route("rss.xml", "./routes/rss.ts"),
  route("robots.txt", "./routes/robots.ts"),
  route("llms.txt", "./routes/llms.ts"),
] satisfies RouteConfig;
