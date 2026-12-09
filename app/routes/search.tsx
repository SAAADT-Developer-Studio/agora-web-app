import type { Route } from "./+types/search";
import { data, Link, useNavigation } from "react-router";
import { LoaderCircle, Search } from "lucide-react";
import { memo, useEffect, useMemo, useState, type ReactNode } from "react";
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
  getLocalSearchResults,
  highlightPattern,
  normalizeSearchQuery,
  putLocalSearchResults,
  SEARCH_QUERY_MAX,
  searchWords,
  searchWordsStories,
  SEMANTIC_FALLBACK_THRESHOLD,
  type SearchResult,
} from "~/lib/services/search";
import { shortAgo } from "~/lib/utrinki/model";
import { cn } from "~/lib/utils";
import { resolvePlural } from "~/utils/resolvePlural";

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
      {
        query,
        newest,
        results: [] as SearchResult[],
        canSemantic: false,
        error: false,
      },
      { headers: cached },
    );
  }

  const { db, measurer, cloudflare } = getAppContext(context);
  const canSemantic = Boolean(cloudflare.env.OPENAI_API_KEY);
  try {
    const normalized = normalizeSearchQuery(query);
    const localHit = getLocalSearchResults(normalized, newest);
    if (localHit !== null) {
      return data(
        { query, newest, results: localHit, canSemantic, error: false },
        { headers: measurer.appendServerTimingHeaders(new Headers(cached)) },
      );
    }

    const results = await measurer.time("searchWords", () =>
      searchWordsStories(db, query, newest),
    );
    putLocalSearchResults(normalized, newest, results);

    return data(
      { query, newest, results, canSemantic, error: false },
      { headers: measurer.appendServerTimingHeaders(new Headers(cached)) },
    );
  } catch (error) {
    console.error("search failed", error);
    return data(
      {
        query,
        newest,
        results: [] as SearchResult[],
        canSemantic: false,
        error: true,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}

/** Wraps every word that starts like a query word, the way the database matched it. */
function Highlight({
  text,
  pattern,
}: {
  text: string;
  pattern: RegExp | null;
}) {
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
  pattern,
  limit,
}: {
  story: SearchResult;
  pattern: RegExp | null;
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
              <Highlight text={article.title} pattern={pattern} />
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Thumb({
  story,
  className,
}: {
  story: SearchResult;
  className: string;
}) {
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

function Meta({ story, now }: { story: SearchResult; now: number }) {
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

function LeadResult({
  story,
  pattern,
}: {
  story: SearchResult;
  pattern: RegExp | null;
}) {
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
            prefetch="intent"
            className="group-hover:text-link block transition-colors first-letter:uppercase after:absolute after:inset-0 after:content-['']"
          >
            <Highlight text={story.title} pattern={pattern} />
          </Link>
        </h2>
        {story.summary && (
          <p className="text-primary/70 mt-3 line-clamp-3 text-[15px] leading-relaxed">
            {story.summary}
          </p>
        )}
        <Matches story={story} pattern={pattern} limit={3} />
        <BiasBar bias={story.bias} adaptive className="mt-auto pt-6" />
      </div>
    </article>
  );
}

function ResultRow({
  story,
  pattern,
  index,
}: {
  story: SearchResult;
  pattern: RegExp | null;
  index: number;
}) {
  const now = useClientNow();
  return (
    <li
      className="search-rise group relative flex gap-4 py-5"
      style={{ animationDelay: `${Math.min(index, 6) * 20}ms` }}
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
            prefetch="intent"
            className="group-hover:text-link block transition-colors first-letter:uppercase after:absolute after:inset-0 after:content-['']"
          >
            <Highlight text={story.title} pattern={pattern} />
          </Link>
        </h2>
        <BiasBar
          bias={story.bias}
          adaptive
          compact
          className="mt-2.5 max-w-xs"
        />
        <Matches story={story} pattern={pattern} limit={2} />
      </div>
    </li>
  );
}

const ResultsList = memo(function ResultsList({
  query,
  newest,
  results,
  semanticResults,
  semanticLoading,
  pattern,
}: {
  query: string;
  newest: boolean;
  results: SearchResult[];
  semanticResults: SearchResult[];
  semanticLoading: boolean;
  pattern: RegExp | null;
}) {
  const primary = results.length > 0 ? results : semanticResults;
  const related = results.length > 0 ? semanticResults : [];
  const totalCount = primary.length + related.length;
  const [lead, ...rest] = primary;
  const storyWord = resolvePlural({
    count: totalCount,
    singular: "zgodba",
    dual: "zgodbi",
    plural: "zgodb",
  });

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
        <p className="text-primary/60 text-sm font-semibold" aria-live="polite">
          {totalCount} {storyWord} za{" "}
          <span className="text-primary">»{query}«</span>
        </p>
        <SortToggle query={query} newest={newest} />
      </div>
      <div className="search-rise">
        <LeadResult story={lead} pattern={pattern} />
      </div>
      {rest.length > 0 && (
        <ul className="divide-primary/10 mt-4 divide-y">
          {rest.map((story, index) => (
            <ResultRow
              key={story.id}
              story={story}
              pattern={pattern}
              index={index + 1}
            />
          ))}
        </ul>
      )}
      {semanticLoading && results.length > 0 && (
        <p className="text-primary/50 mt-6 flex items-center gap-2 px-1 text-sm">
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
          Iščemo še sorodne zgodbe po pomenu …
        </p>
      )}
      {related.length > 0 && (
        <section className="mt-10">
          <h2 className="text-primary/60 mb-2 px-1 text-xs font-semibold tracking-wider uppercase">
            Sorodne po pomenu
          </h2>
          <ul className="divide-primary/10 divide-y">
            {related.map((story, index) => (
              <ResultRow
                key={story.id}
                story={story}
                pattern={pattern}
                index={index}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
});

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

function semanticHref(query: string, newest: boolean, excludeIds: number[]) {
  const params = new URLSearchParams({ q: query });
  if (newest) params.set(SORT_PARAM, SORT_NEWEST);
  if (excludeIds.length > 0) params.set("izkljuci", excludeIds.join(","));
  return `/api/iskanje-pomen?${params.toString()}`;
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
            prefetch="intent"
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
  const { query, newest, results, canSemantic, error } = loaderData;
  const navigation = useNavigation();
  const needsSemantic =
    canSemantic &&
    !error &&
    query.length > 0 &&
    results.length < SEMANTIC_FALLBACK_THRESHOLD;
  const semanticKey = needsSemantic
    ? `${query}|${newest ? "1" : "0"}|${results.map((r) => r.id).join(",")}`
    : null;
  const [semanticState, setSemanticState] = useState<{
    key: string | null;
    results: SearchResult[];
    done: boolean;
  }>({ key: null, results: [], done: false });

  useEffect(() => {
    if (!semanticKey) return;
    const controller = new AbortController();
    const excludeIds = results.map((r) => r.id);
    fetch(semanticHref(query, newest, excludeIds), {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : { results: [] }))
      .then((payload) => {
        const next = Array.isArray((payload as { results?: unknown }).results)
          ? ((payload as { results: SearchResult[] }).results)
          : [];
        setSemanticState({ key: semanticKey, results: next, done: true });
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setSemanticState({ key: semanticKey, results: [], done: true });
      });
    return () => controller.abort();
  }, [semanticKey, query, newest, results]);

  const semanticResults =
    semanticKey && semanticState.key === semanticKey
      ? semanticState.results
      : [];
  const semanticLoading =
    Boolean(semanticKey) &&
    !(semanticState.key === semanticKey && semanticState.done);

  const pending =
    navigation.state !== "idle" && navigation.location?.pathname === "/iskanje";
  const words = useMemo(() => searchWords(query), [query]);
  const pattern = useMemo(() => highlightPattern(words), [words]);
  const hasAnyResults = results.length > 0 || semanticResults.length > 0;

  return (
    <Page className="max-w-4xl">
      {/* The search field lives in the header. */}
      <h1 className="sr-only">Iskanje</h1>

      <div
        className={cn(
          "mt-2 transition-opacity duration-200 md:mt-0",
          pending && hasAnyResults && "opacity-45",
        )}
        aria-busy={pending || semanticLoading}
      >
        {(pending || semanticLoading) && !hasAnyResults ? (
          <ResultsSkeleton />
        ) : error ? (
          <Notice title="Iskanje trenutno ne deluje">
            Poskusi znova čez minuto.
          </Notice>
        ) : words.length === 0 ? (
          <EmptyState />
        ) : !hasAnyResults ? (
          <Notice title={`Ni zadetkov za »${query}«`}>
            Poskusi z drugo besedo ali krajšim izrazom.
          </Notice>
        ) : (
          <ResultsList
            query={query}
            newest={newest}
            results={results}
            semanticResults={semanticResults}
            semanticLoading={semanticLoading}
            pattern={pattern}
          />
        )}
      </div>
    </Page>
  );
}
