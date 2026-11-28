/**
 * ISO time of the story row (`last_article_published_at`).
 * The reel stores this when a card is seen. Listing cards expose the same
 * value as `lastPublishedAt`, so the home rail sinks a story on the same clock.
 */
export function storyRowUpdatedAt(lastArticlePublishedAt: string) {
  return new Date(lastArticlePublishedAt).toISOString();
}
