import type { ArticleType } from "~/lib/services/ranking";
import { Article } from "./article";
import ArticleBig from "./article-big";

export default function HeroArticles({
  articles,
  section,
}: {
  articles: ArticleType[];
  /** Category page key: its chip leads, other cards drop the repeat. */
  section?: string;
}) {
  if (articles.length === 0) return null;

  return (
    <>
      <ArticleBig {...articles[0]} section={section} />
      {articles.slice(1, 5).map((article) => (
        <Article key={article.id} {...article} section={section} />
      ))}
      {articles[5] && (
        <div className="hidden lg:block">
          <Article key={articles[5].id} {...articles[5]} section={section} />
        </div>
      )}
    </>
  );
}
