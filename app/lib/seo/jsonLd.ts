import {
  FACEBOOK_URL,
  INSTAGRAM_URL,
  ORGANIZATION_LOGO_URL,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  TWITTER_URL,
} from "./constants";
import { cleanSeoText } from "./story";

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      url: ORGANIZATION_LOGO_URL,
      width: 512,
      height: 512,
    },
    sameAs: [TWITTER_URL, FACEBOOK_URL, INSTAGRAM_URL],
    description: SITE_DESCRIPTION,
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: SITE_URL,
    inLanguage: "sl-SI",
    description: SITE_DESCRIPTION,
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
    },
  };
}

export function breadcrumbJsonLd(items: Array<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: new URL(item.path, SITE_URL).href,
    })),
  };
}

/** Google truncates `headline` past 110 characters in rich results. */
const HEADLINE_MAX = 110;

export function newsArticleJsonLd({
  headline,
  description,
  image,
  images,
  url,
  datePublished,
  dateModified,
  keywords,
  section,
  articleBody,
  sources,
}: {
  headline: string;
  description: string;
  image?: string;
  /** Several photos; Google picks the best fit for each surface. Wins over `image`. */
  images?: string[];
  url: string;
  datePublished: string;
  dateModified: string;
  keywords?: string[];
  section?: string;
  /** Plain-text body (e.g. the story summary) for search and AI answers. */
  articleBody?: string;
  sources: Array<{
    title: string;
    url: string;
    publishedAt: string;
    providerName: string;
    providerUrl?: string;
  }>;
}) {
  const cleanHeadline = cleanSeoText(headline);
  const cleanDescription = cleanSeoText(description);
  const imageList = images?.length ? images : image ? [image] : undefined;
  const wordCount = articleBody
    ? articleBody.trim().split(/\s+/).filter(Boolean).length
    : undefined;
  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    "@id": `${url}#article`,
    url,
    headline:
      cleanHeadline.length > HEADLINE_MAX
        ? `${cleanHeadline.slice(0, HEADLINE_MAX - 1).trimEnd()}…`
        : cleanHeadline,
    name: cleanHeadline,
    description: cleanDescription,
    image: imageList,
    thumbnailUrl: imageList?.[0],
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    datePublished,
    dateModified,
    inLanguage: "sl-SI",
    isAccessibleForFree: true,
    articleSection: section,
    articleBody,
    wordCount,
    keywords: keywords?.length ? keywords.join(", ") : undefined,
    author: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
    },
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: ORGANIZATION_LOGO_URL,
      },
    },
    citation: sources.map((source) => ({
      "@type": "NewsArticle",
      headline: cleanSeoText(source.title),
      url: source.url,
      datePublished: source.publishedAt,
      author: {
        "@type": "NewsMediaOrganization",
        name: source.providerName,
        url: source.providerUrl,
      },
    })),
  };
}

export function collectionPageJsonLd({
  name,
  description,
  url,
}: {
  name: string;
  description: string;
  url: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    description,
    url,
    isPartOf: {
      "@type": "WebSite",
      name: SITE_NAME,
      url: SITE_URL,
    },
    inLanguage: "sl-SI",
  };
}

export function newsMediaOrganizationJsonLd({
  name,
  url,
  description,
  logo,
  sameAs,
}: {
  name: string;
  url: string;
  description: string;
  logo?: string;
  sameAs?: string[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "NewsMediaOrganization",
    name,
    url,
    description,
    logo: logo
      ? {
          "@type": "ImageObject",
          url: logo,
        }
      : undefined,
    sameAs: sameAs?.length ? sameAs : undefined,
  };
}

export function faqPageJsonLd(
  faqs: Array<{ question: string; answer: string }>,
) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };
}

/** Ordered list of story links on collection pages (home, categories, blindspots, outlets). */
export function itemListJsonLd({
  name,
  url,
  items,
}: {
  name: string;
  url: string;
  items: Array<{ name: string; path: string }>;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: cleanSeoText(name),
    url,
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: cleanSeoText(item.name),
      url: new URL(item.path, SITE_URL).href,
    })),
  };
}
