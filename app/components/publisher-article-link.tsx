import type { ReactNode } from "react";

function withReferralParams(href: string): string {
  try {
    const url = new URL(href);
    if (url.protocol !== "https:" && url.protocol !== "http:") return href;

    url.searchParams.set("utm_source", "vidik");
    url.searchParams.set("utm_medium", "referral");
    return url.href;
  } catch {
    return href;
  }
}

export function PublisherArticleLink({
  href,
  articleId,
  outletKey,
  source,
  storyCategory,
  ...props
}: {
  href: string;
  articleId: number;
  outletKey: string;
  source: "story" | "utrinki" | "legacy_article" | "local_elections";
  storyCategory?: string | null;
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  function captureClick() {
    window.posthog?.capture("outbound_article_click", {
      outlet_key: outletKey,
      article_id: articleId,
      article_url: href,
      source,
      ...(storyCategory ? { story_category: storyCategory } : {}),
    });
  }

  return (
    <a
      {...props}
      href={withReferralParams(href)}
      target="_blank"
      rel="noopener"
      referrerPolicy="strict-origin"
      onClick={(event) => {
        if (!event.defaultPrevented) captureClick();
      }}
      onAuxClick={(event) => {
        if (event.button === 1 && !event.defaultPrevented) captureClick();
      }}
    />
  );
}
