import type { Route } from "./+types/search";
import { data, Link, useNavigation } from "react-router";
import { Search } from "lucide-react";
import type { ReactNode } from "react";
import logoNoText from "~/assets/logo-no-text.svg";
import {
  searchHref,
  SORT_NEWEST,
  SORT_PARAM,
} from "~/components/header-search";
import { Page } from "~/components/page";
import { useClientNow } from "~/components/render-clock";
import { BiasBar } from "~/components/utrinki/story-card";
import { getAppContext } from "~/lib/appContext";
import { getSeoMetas } from "~/lib/seo";
import {
  embedQuery,
  SEARCH_QUERY_MAX,
  searchStories,
  searchWords,
  highlightPattern,
} from "~/lib/services/search";
import { hydrateUtrinkiStories } from "~/lib/utrinki/load";
import { shortAgo, type UtrinkiStory } from "~/lib/utrinki/model";
import { cn } from "~/lib/utils";
import { resolvePlural } from "~/utils/resolvePlural";

type Result = UtrinkiStory & { matches: UtrinkiStory["articles"] };

export function meta({ loaderData, location }: Route.MetaArgs) {
  return getSeoMetas({
    title: loaderData?.query
      ? `${loaderData.query} | Iskanje | Vidik`
      : "Iskanje | Vidik",
    description: "Poišči zgodbe po besedah ali po pomenu.",
    pathname: location.pathname,
    noindex: true,
  });
}

export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return loaderHeaders;
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const params = new URL(request.url).searchParams;
  const query = (params.get("q") ?? "").trim().slice(0, SEARCH_QUERY_MAX);
  const newest = params.get(SORT_PARAM) === SORT_NEWEST;
  const cached = { "Cache-Control": "public, max-age=300, s-maxage=1800" };
  if (searchWords(query).length === 0) {
    return data(
      { query, newest, results: [] as Result[], error: false },
      { headers: cached },
    );
  }

  const { db, measurer, cloudflare } = getAppContext(context);
  const apiKey = cloudflare.env.OPENAI_API_KEY;
  try {
    // Words-only when the embedding is unavailable; the page still answers.
    const embedding = apiKey
      ? await measurer
          .time("embedQuery", () =>
            embedQuery(query, apiKey, AbortSignal.timeout(2500)),
          )
          .catch((error) => {
            console.error("search embedding failed", error);
            return null;
          })
      : null;
    const hits = await measurer.time("searchStories", () =>
      searchStories(db, query, embedding, newest),
    );
    const stories = await measurer.time("hydrateSearch", () =>
      hydrateUtrinkiStories(
        db,
        hits.map((hit) => hit.storyId),
      ),
    );
    const matchedIds = new Map(
      hits.map((hit) => [hit.storyId, hit.articleIds]),
    );
    const results: Result[] = stories.map((story) => {
      const byId = new Map(story.articles.map((a) => [a.id, a]));
      return {
        ...story,
        matches: (matchedIds.get(story.id) ?? []).flatMap((id) => {
          const article = byId.get(id);
          return article ? [article] : [];
        }),
      };
    });
    return data(
      { query, newest, results, error: false },
      { headers: measurer.appendServerTimingHeaders(new Headers(cached)) },
    );
  } catch (error) {
    console.error("search failed", error);
    return data(
      { query, newest, results: [] as Result[], error: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}

/** Wraps every word that starts like a query word, the way the database matched it. */
function Highlight({ text, words }: { text: string; words: string[] }) {
  const pattern = highlightPattern(words);
  if (!pattern) return <>{text}</>;
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <mark
            key={i}
            className="rounded-[3px] bg-[#0084e5]/14 [box-decoration-break:clone] px-[2px] text-inherit dark:bg-[#4aa8ff]/22"
          >
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

const sideDot = {
  left: "bg-[#ff706f]",
  center: "bg-[#cfcfcf] dark:bg-white",
  right: "bg-[#0084e5]",
} as const;

function Matches({
  story,
  words,
  limit,
}: {
  story: Result;
  words: string[];
  limit: number;
}) {
  const shown = story.matches.slice(0, limit);
  if (shown.length === 0) return null;
  return (
    <ul className="mt-3 space-y-1.5">
      {shown.map((article) => (
        <li key={article.id} className="flex gap-2 text-[13.5px] leading-snug">
          <span
            aria-hidden
            className={cn(
              "mt-[0.45em] size-1.5 shrink-0 rounded-full",
              article.side ? sideDot[article.side] : "bg-current/30",
            )}
          />
          <span className="min-w-0">
            <span className="text-primary font-semibold">
              {article.providerName}
            </span>
            <span className="text-primary/40"> · </span>
            <span className="text-primary/75">
              <Highlight text={article.title} words={words} />
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Thumb({ story, className }: { story: Result; className: string }) {
  return (
    <span
      className={cn(
        "bg-primary/[0.06] grid shrink-0 place-items-center overflow-hidden",
        className,
      )}
    >
      {story.imageUrl ? (
        <img
          src={story.imageUrl}
          alt=""
          loading="lazy"
          className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      ) : (
        <img src={logoNoText} alt="" className="size-8 opacity-30" />
      )}
    </span>
  );
}

function Meta({ story, now }: { story: Result; now: number }) {
  return (
    <span
      className="block text-[12px] font-semibold tracking-wide"
      suppressHydrationWarning
    >
      <span className="text-[#0074cc] uppercase dark:text-[#4aa8ff]">
        {story.categoryLabel}
      </span>
      <span className="text-primary/50">
        {" · "}
        {shortAgo(story.updatedAt, now)}
        {" · "}
        {story.coverageLabel}
      </span>
    </span>
  );
}

function LeadResult({ story, words }: { story: Result; words: string[] }) {
  const now = useClientNow();
  return (
    <article className="group bg-surface-light text-surface-light-text border-primary/10 hover:border-primary/25 relative grid overflow-hidden rounded-2xl border transition-colors md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <Thumb
        story={story}
        className="aspect-[16/9] md:aspect-auto md:min-h-80"
      />
      <div className="flex flex-col p-5 md:p-7">
        <Meta story={story} now={now} />
        <h2 className="mt-2 text-[1.45rem] leading-[1.15] font-bold tracking-tight text-balance md:text-[1.85rem]">
          <Link
            to={story.storyPath}
            className="group-hover:text-link block transition-colors first-letter:uppercase after:absolute after:inset-0 after:content-['']"
          >
            <Highlight text={story.title} words={words} />
          </Link>
        </h2>
        {story.summary && (
          <p className="text-primary/70 mt-3 line-clamp-3 text-[15px] leading-relaxed">
            {story.summary}
          </p>
        )}
        <Matches story={story} words={words} limit={3} />
        <BiasBar bias={story.bias} adaptive className="mt-auto pt-6" />
      </div>
    </article>
  );
}

function ResultRow({
  story,
  words,
  index,
}: {
  story: Result;
  words: string[];
  index: number;
}) {
  const now = useClientNow();
  return (
    <li
      className="search-rise group relative flex gap-4 py-5"
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
    >
      <Thumb
        story={story}
        className="aspect-[4/3] w-24 self-start rounded-lg sm:w-36"
      />
      <div className="min-w-0 flex-1">
        <Meta story={story} now={now} />
        <h2 className="text-primary mt-1 text-[16.5px] leading-snug font-bold text-pretty sm:text-lg">
          <Link
            to={story.storyPath}
            className="group-hover:text-link block transition-colors first-letter:uppercase after:absolute after:inset-0 after:content-['']"
          >
            <Highlight text={story.title} words={words} />
          </Link>
        </h2>
        <BiasBar
          bias={story.bias}
          adaptive
          compact
          className="mt-2.5 max-w-xs"
        />
        <Matches story={story} words={words} limit={2} />
      </div>
    </li>
  );
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-primary/10 rounded-2xl border px-6 py-14 text-center">
      <p className="text-primary text-lg font-semibold">{title}</p>
      <p className="text-primary/60 mx-auto mt-1 max-w-sm text-[15px] leading-snug">
        {children}
      </p>
    </div>
  );
}

function SortToggle({ query, newest }: { query: string; newest: boolean }) {
  const options = [
    { label: "Najbolj ustrezno", value: false },
    { label: "Najnovejše", value: true },
  ];
  return (
    <nav
      aria-label="Razvrsti zadetke"
      className="bg-primary/[0.06] flex shrink-0 rounded-full p-0.5 text-[13px] font-semibold"
    >
      {options.map((option) => {
        const active = option.value === newest;
        return (
          <Link
            key={option.label}
            to={searchHref(query, option.value)}
            replace
            preventScrollReset
            aria-current={active ? "true" : undefined}
            className={cn(
              "rounded-full px-3 py-1.5 transition-colors focus-visible:ring-2 focus-visible:ring-[#0084e5] focus-visible:outline-none",
              active
                ? "bg-surface-light text-primary shadow-xs"
                : "text-primary/60 hover:text-primary",
            )}
          >
            {option.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Before the first search: points at the header field. */
function EmptyState() {
  return (
    <div className="search-rise px-6 py-16 text-center md:py-24">
      <span className="bg-primary/[0.06] text-primary/50 mx-auto grid size-14 place-items-center rounded-full">
        <Search className="size-6" aria-hidden />
      </span>
      <p className="text-primary mt-4 text-lg font-semibold">Kaj te zanima?</p>
      <p className="text-primary/60 mx-auto mt-1 max-w-sm text-[15px] leading-snug">
        Iščemo po besedah in po pomenu, zato najdeš zgodbo tudi, ko mediji
        uporabijo druge besede kot ti.
      </p>
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <div aria-hidden>
      <div className="bg-primary/10 mb-4 h-4 w-40 animate-pulse rounded" />
      <div className="bg-primary/10 h-72 animate-pulse rounded-2xl md:h-80" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex gap-4 py-5">
          <div className="bg-primary/10 aspect-[4/3] w-24 animate-pulse rounded-lg sm:w-36" />
          <div className="flex-1 space-y-2.5 pt-1">
            <div className="bg-primary/10 h-3 w-32 animate-pulse rounded" />
            <div className="bg-primary/10 h-4 w-4/5 animate-pulse rounded" />
            <div className="bg-primary/10 h-1 w-48 animate-pulse rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function SearchRoute({ loaderData }: Route.ComponentProps) {
  const { query, newest, results, error } = loaderData;
  const navigation = useNavigation();
  const pending =
    navigation.state !== "idle" && navigation.location?.pathname === "/iskanje";
  const words = searchWords(query);
  const [lead, ...rest] = results;
  const storyWord = resolvePlural({
    count: results.length,
    singular: "zgodba",
    dual: "zgodbi",
    plural: "zgodb",
  });

  return (
    <Page className="max-w-4xl">
      {/* The search field lives in the header. */}
      <h1 className="sr-only">Iskanje</h1>

      <div
        className={cn(
          "mt-2 transition-opacity duration-200 md:mt-0",
          pending && results.length > 0 && "opacity-45",
        )}
        aria-busy={pending}
      >
        {pending && results.length === 0 ? (
          <ResultsSkeleton />
        ) : error ? (
          <Notice title="Iskanje trenutno ne deluje">
            Poskusi znova čez minuto.
          </Notice>
        ) : words.length === 0 ? (
          <EmptyState />
        ) : results.length === 0 ? (
          <Notice title={`Ni zadetkov za »${query}«`}>
            Poskusi z drugo besedo ali krajšim izrazom.
          </Notice>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
              <p
                className="text-primary/60 text-sm font-semibold"
                aria-live="polite"
              >
                {results.length} {storyWord} za{" "}
                <span className="text-primary">»{query}«</span>
              </p>
              <SortToggle query={query} newest={newest} />
            </div>
            <div className="search-rise">
              <LeadResult story={lead} words={words} />
            </div>
            {rest.length > 0 && (
              <ul className="divide-primary/10 mt-4 divide-y">
                {rest.map((story, index) => (
                  <ResultRow
                    key={story.id}
                    story={story}
                    words={words}
                    index={index + 1}
                  />
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </Page>
  );
}
