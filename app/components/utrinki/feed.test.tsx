// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactElement } from "react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryRouter,
  MemoryRouter,
  RouterProvider,
  useLoaderData,
  useLocation,
} from "react-router";
import { Toaster } from "sonner";
import { UtrinkiFeed } from "~/components/utrinki/feed";
import { fixtureUtrinkiPage } from "~/lib/utrinki/fixtures";
import { shouldRevalidate as reelShouldRevalidate } from "~/routes/utrinki";
import { resetDocumentNavigationForTests } from "~/lib/utrinki/navigation";
import { UTRINKI_KEYS, UTRINKI_SCROLL_KEY } from "~/lib/utrinki/store";
import type { UtrinkiPage, UtrinkiStory } from "~/lib/utrinki/model";

vi.mock("react-router", async () => {
  const actual =
    await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    useNavigation: () => ({ state: "idle", location: undefined }),
  };
});

const jumps: string[] = [];

beforeEach(() => {
  jumps.length = 0;
  localStorage.clear();
  sessionStorage.clear();
  resetDocumentNavigationForTests();
  HTMLElement.prototype.scrollIntoView = function scrollIntoView() {
    jumps.push(
      this.getAttribute("data-feed-index") ??
        this.getAttribute("data-story-id") ??
        "",
    );
  };
  vi.stubGlobal(
    "matchMedia",
    (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener() {},
        removeEventListener() {},
        addListener() {},
        removeListener() {},
        dispatchEvent() {
          return false;
        },
      }) satisfies MediaQueryList,
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: IntersectionObserverCallback) {
        showCard.observe = (entries) => {
          callback(entries, this as unknown as IntersectionObserver);
        };
      }
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    },
  );
});

const showCard = Object.assign(
  (index: number) => {
    const target = document.querySelector(`[data-feed-index="${index}"]`);
    if (!target || !showCard.observe) {
      throw new Error(`no card at ${index}`);
    }
    showCard.observe([
      {
        isIntersecting: true,
        intersectionRatio: 1,
        target,
      } as IntersectionObserverEntry,
    ]);
  },
  { observe: null as ((entries: IntersectionObserverEntry[]) => void) | null },
);

function storedSeen() {
  return JSON.parse(localStorage.getItem(UTRINKI_KEYS.seen) ?? "{}") as Record<
    string,
    { updatedAt?: string }
  >;
}

function counterText() {
  return document.querySelector("[aria-live='polite']")?.textContent ?? "";
}

function LocationEcho() {
  const location = useLocation();
  return (
    <div data-testid="location">
      {location.pathname}
      {location.search}
    </div>
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function renderRouter(ui: ReactElement) {
  const fetchPage = globalThis.fetch;
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    typeof input === "string" && input.startsWith("/api/utrinki/vsecki/")
      ? Promise.resolve(Response.json({ count: 0, liked: false }))
      : fetchPage(input, init),
  );
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

function renderFeed(
  page: UtrinkiPage,
  requestLike = async (_init?: RequestInit) =>
    Response.json({ count: 0, liked: false }),
) {
  const fetchPage = globalThis.fetch;
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    typeof input === "string" && input.startsWith("/api/utrinki/vsecki/")
      ? requestLike(init)
      : fetchPage(input, init),
  );
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <Toaster />
        <UtrinkiFeed page={page} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function pageOf(stories: UtrinkiStory[], hasMore: boolean): UtrinkiPage {
  const base = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
  return { ...base, stories, hasMore, page: 0 };
}

function json(page: UtrinkiPage) {
  return new Response(JSON.stringify(page), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("utrinki feed", () => {
  it("loads older pages on its own when every story is hidden", async () => {
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    localStorage.setItem(
      UTRINKI_KEYS.hidden,
      JSON.stringify(
        Object.fromEntries(
          source.stories.map((story) => [
            String(story.id),
            { hiddenAt: Date.now() },
          ]),
        ),
      ),
    );
    const older = { ...source.stories[0], id: 555, title: "Starejša zgodba" };
    const requested: string[] = [];
    vi.stubGlobal("fetch", async (input: string) => {
      requested.push(input);
      return json({ ...pageOf([older], false), page: 1 });
    });

    renderFeed({ ...source, hasMore: true });

    expect(screen.getByText("Nalagam nove sklope …")).toBeTruthy();
    expect(await screen.findByText("Starejša zgodba")).toBeTruthy();
    expect(requested).toEqual(["/api/utrinki?stran=1"]);
    expect(
      screen.queryByRole("button", { name: "Starejši sklopi" }),
    ).toBeNull();
  });

  it("offers a retry when the next page fails", async () => {
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    vi.stubGlobal("fetch", async () => new Response("", { status: 500 }));

    renderFeed(pageOf([source.stories[0]], true));

    expect(
      await screen.findByRole("button", { name: "Poskusi znova" }),
    ).toBeTruthy();
    expect(screen.getByText("Nalaganje ni uspelo")).toBeTruthy();
  });

  it("uses the empty-category copy when the page has no stories", () => {
    renderFeed(pageOf([], false));

    expect(screen.getByText("Ni sklopov")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Starejši sklopi" }),
    ).toBeNull();
  });

  it("shows the shared count and toggles a persisted like", async () => {
    const user = userEvent.setup();
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    const page = pageOf([source.stories[0]], false);
    let liked = false;
    const requestLike = vi.fn(async (init?: RequestInit) => {
      if (init?.method === "PUT") liked = true;
      if (init?.method === "DELETE") liked = false;
      return Response.json({ count: liked ? 8 : 7, liked });
    });
    const first = renderFeed(page, requestLike);

    const button = screen.getByRole("button", {
      name: "Všeč mi je",
      pressed: false,
    });
    expect(await within(button).findByText("7")).toBeTruthy();
    await user.click(button);
    await waitFor(() =>
      expect(button.getAttribute("aria-disabled")).toBe("false"),
    );
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(within(button).getByText("8")).toBeTruthy();

    first.unmount();
    renderFeed(page, requestLike);
    const savedLike = await screen.findByRole("button", {
      name: "Všeč mi je",
      pressed: true,
    });
    expect(within(savedLike).getByText("8")).toBeTruthy();
    await user.click(savedLike);
    await waitFor(() =>
      expect(savedLike.getAttribute("aria-disabled")).toBe("false"),
    );
    expect(savedLike.getAttribute("aria-pressed")).toBe("false");
    expect(within(savedLike).getByText("7")).toBeTruthy();
    expect(requestLike.mock.calls.map(([init]) => init?.method)).toEqual([
      "GET",
      "PUT",
      "GET",
      "DELETE",
    ]);
  });

  it("keeps loading past duplicate pages and restores without a jump", async () => {
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    const [first, second, , , , saved, extra] = source.stories;
    sessionStorage.setItem(
      UTRINKI_SCROLL_KEY,
      JSON.stringify({
        category: "aktualno",
        storyId: saved.id,
        page: 3,
      }),
    );
    const queue: { stran: string; resolve: (response: Response) => void }[] =
      [];
    vi.stubGlobal("fetch", (input: RequestInfo | URL) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      const stran =
        new URL(url, "http://localhost").searchParams.get("stran") ?? "";
      return new Promise<Response>((resolve) => {
        queue.push({ stran, resolve });
      });
    });

    renderFeed(pageOf([first, second], true));
    await waitFor(() => expect(queue.map((item) => item.stran)).toEqual(["1"]));
    // Pages 1 and 2 only repeat stories already on the reel.
    queue[0].resolve(json({ ...pageOf([first, second], true), page: 1 }));
    await waitFor(() =>
      expect(queue.map((item) => item.stran)).toEqual(["1", "2"]),
    );
    queue[1].resolve(json({ ...pageOf([first, second], true), page: 2 }));
    await waitFor(() =>
      expect(queue.map((item) => item.stran)).toEqual(["1", "2", "3"]),
    );

    jumps.length = 0;
    // The reel records its own position on mount; put the target back.
    sessionStorage.setItem(
      UTRINKI_SCROLL_KEY,
      JSON.stringify({ category: "aktualno", storyId: saved.id, page: 3 }),
    );
    queue[2].resolve(json({ ...pageOf([extra, saved], false), page: 3 }));

    await waitFor(() => {
      expect(
        document.querySelector(`[data-story-id="${saved.id}"]`),
      ).toBeTruthy();
    });
    // Only the scroll restore moves the reel, straight to the saved story.
    const savedIndex = document
      .querySelector(`[data-story-id="${saved.id}"]`)
      ?.getAttribute("data-feed-index");
    expect(jumps).toEqual([savedIndex]);
  });

  it("stops asking when the server returns a different page", async () => {
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    const requested: string[] = [];
    vi.stubGlobal("fetch", async (input: string) => {
      requested.push(input);
      // Past the cap the server answers with its last page again.
      return json({ ...pageOf([source.stories[1]], true), page: 0 });
    });

    renderFeed(pageOf([source.stories[0]], true));

    expect(await screen.findByText("Vse si pregledal")).toBeTruthy();
    expect(requested).toHaveLength(1);
  });

  it("shows the swipe hint once per browser, ever", async () => {
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    renderFeed(source);

    expect(
      await screen.findByText("Povleci navzgor", {}, { timeout: 2000 }),
    ).toBeTruthy();
    expect(localStorage.getItem(UTRINKI_KEYS.hint)).not.toBeNull();

    cleanup();
    renderFeed(source);
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(screen.queryByText("Povleci navzgor")).toBeNull();
  });

  it("keeps a story opened from a link first, even when already seen", () => {
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    const focus = source.stories[0];
    localStorage.setItem(
      UTRINKI_KEYS.seen,
      JSON.stringify({
        [String(focus.id)]: { seenAt: Date.now(), updatedAt: focus.updatedAt },
      }),
    );

    renderFeed({ ...source, focus: focus.id });

    const first = document.querySelector("[data-feed-index='0']");
    expect(first?.getAttribute("data-story-id")).toBe(String(focus.id));
  });

  it("does not pin a seen story when the reel itself wrote the url", async () => {
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    const [focus, next] = source.stories;
    localStorage.setItem(
      UTRINKI_KEYS.seen,
      JSON.stringify({
        [String(focus.id)]: { seenAt: Date.now(), updatedAt: focus.updatedAt },
      }),
    );

    renderRouter(
      <MemoryRouter
        initialEntries={[
          {
            pathname: "/utrinki",
            search: `?zgodba=${focus.id}`,
            state: { utrinkiSync: true },
          },
        ]}
      >
        <UtrinkiFeed page={{ ...source, focus: focus.id }} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        document
          .querySelector("[data-feed-index='0']")
          ?.getAttribute("data-story-id"),
      ).toBe(String(next.id));
    });
  });

  it("pins a seen focus when the reader comes back to that card", async () => {
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    const focus = source.stories[0];
    localStorage.setItem(
      UTRINKI_KEYS.seen,
      JSON.stringify({
        [String(focus.id)]: { seenAt: Date.now(), updatedAt: focus.updatedAt },
      }),
    );
    sessionStorage.setItem("vidik.utrinki.v1.mounted", "1");

    renderRouter(
      <MemoryRouter
        initialEntries={[
          {
            pathname: "/utrinki",
            search: `?zgodba=${focus.id}`,
            state: { utrinkiSync: true },
          },
        ]}
      >
        <UtrinkiFeed page={{ ...source, focus: focus.id }} />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        document
          .querySelector("[data-feed-index='0']")
          ?.getAttribute("data-story-id"),
      ).toBe(String(focus.id));
    });
  });

  it("keeps stories from an earlier visit when a new card is marked seen", async () => {
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    const [first, earlier] = source.stories;
    localStorage.setItem(
      UTRINKI_KEYS.seen,
      JSON.stringify({
        [String(earlier.id)]: {
          seenAt: Date.now(),
          updatedAt: earlier.updatedAt,
        },
      }),
    );

    renderFeed(pageOf([first, earlier], false));

    await waitFor(() => {
      const seen = storedSeen();
      expect(seen[String(first.id)]?.updatedAt).toBe(first.updatedAt);
      expect(seen[String(earlier.id)]?.updatedAt).toBe(earlier.updatedAt);
    });
  });

  it("remembers a story after a quick swipe or Back, without waiting to dwell", async () => {
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    const [first, second] = source.stories;
    const started = Date.now();
    const view = renderFeed(pageOf([first, second], false));

    await waitFor(
      () => {
        expect(storedSeen()[String(first.id)]?.updatedAt).toBe(first.updatedAt);
      },
      { timeout: 400 },
    );

    act(() => showCard(1));
    view.unmount();

    expect(storedSeen()[String(first.id)]?.updatedAt).toBe(first.updatedAt);
    expect(storedSeen()[String(second.id)]?.updatedAt).toBe(second.updatedAt);
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it("counts every loaded card", async () => {
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    const first = source.stories.slice(0, 2);
    const older = source.stories.slice(2, 6);
    vi.stubGlobal("fetch", async () =>
      json({ ...pageOf(older, false), page: 1 }),
    );

    renderFeed(pageOf(first, true));

    expect(
      await screen.findByText(
        new RegExp(`Sklop 1 od ${first.length + older.length}`),
      ),
    ).toBeTruthy();
    expect(counterText()).not.toMatch(/od 2\./);
  });

  it("replaces the reel url on swipe, and Back from a story returns to that card", async () => {
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    const stories = source.stories.slice(0, 3);
    function ReelRoute() {
      const loaded = useLoaderData() as ReturnType<typeof pageOf>;
      return (
        <>
          <LocationEcho />
          <UtrinkiFeed page={loaded} />
        </>
      );
    }
    const router = createMemoryRouter(
      [
        { path: "/", element: <div>Domov</div> },
        {
          path: "/utrinki",
          loader({ request }) {
            const focus = Number(
              new URL(request.url).searchParams.get("zgodba"),
            );
            return {
              ...pageOf(stories, false),
              focus:
                Number.isSafeInteger(focus) && focus > 0 ? focus : undefined,
            };
          },
          shouldRevalidate: reelShouldRevalidate,
          Component: ReelRoute,
        },
        { path: "/zgodba/:storyId", element: <div>Zgodba</div> },
      ],
      { initialEntries: ["/", "/utrinki"], initialIndex: 1 },
    );

    renderRouter(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(screen.getByTestId("location").textContent).toContain(
        `zgodba=${stories[0].id}`,
      );
    });

    act(() => showCard(1));

    await waitFor(() => {
      expect(screen.getByTestId("location").textContent).toContain(
        `zgodba=${stories[1].id}`,
      );
    });

    await act(async () => {
      await router.navigate(`/zgodba/${stories[1].id}`);
    });
    expect(screen.getByText("Zgodba")).toBeTruthy();

    await act(async () => {
      await router.navigate(-1);
    });

    await waitFor(() => {
      expect(screen.getByTestId("location").textContent).toContain(
        `zgodba=${stories[1].id}`,
      );
    });
    expect(counterText()).toContain(stories[1].title);

    await act(async () => {
      await router.navigate(-1);
    });
    expect(screen.getByText("Domov")).toBeTruthy();
  });

  it("does not mark or restore the server-first card before the reorder settles", async () => {
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    const [seenFirst, unseen] = source.stories;
    localStorage.setItem(
      UTRINKI_KEYS.seen,
      JSON.stringify({
        [String(seenFirst.id)]: {
          seenAt: Date.now(),
          updatedAt: seenFirst.updatedAt,
        },
      }),
    );
    const scrolls: number[] = [];
    const setItem = sessionStorage.setItem.bind(sessionStorage);
    vi.spyOn(sessionStorage, "setItem").mockImplementation((key, value) => {
      if (key === UTRINKI_SCROLL_KEY) {
        scrolls.push(JSON.parse(String(value)).storyId as number);
      }
      return setItem(key, value);
    });

    renderFeed(pageOf([seenFirst, unseen], false));

    await waitFor(() => {
      expect(
        document
          .querySelector("[data-feed-index='0']")
          ?.getAttribute("data-story-id"),
      ).toBe(String(unseen.id));
    });
    expect(scrolls.includes(seenFirst.id)).toBe(false);
    expect(scrolls[0]).toBe(unseen.id);
    expect(storedSeen()[String(unseen.id)]?.updatedAt).toBe(unseen.updatedAt);
  });

  it("after a refresh, Back from a story returns to that card", async () => {
    vi.spyOn(performance, "getEntriesByType").mockImplementation((type) => {
      if (type !== "navigation") return [];
      return [{ type: "reload" } as PerformanceNavigationTiming];
    });
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    const [alreadySeen, shown, later] = source.stories;
    localStorage.setItem(
      UTRINKI_KEYS.seen,
      JSON.stringify({
        [String(alreadySeen.id)]: {
          seenAt: Date.now(),
          updatedAt: alreadySeen.updatedAt,
        },
      }),
    );
    function ReelRoute() {
      const loaded = useLoaderData() as ReturnType<typeof pageOf>;
      return <UtrinkiFeed page={loaded} />;
    }
    const router = createMemoryRouter(
      [
        {
          path: "/utrinki",
          loader({ request }) {
            const focus = Number(
              new URL(request.url).searchParams.get("zgodba"),
            );
            return {
              ...pageOf([alreadySeen, shown, later], false),
              stories: [alreadySeen, shown, later].map((story) => ({
                ...story,
              })),
              focus:
                Number.isSafeInteger(focus) && focus > 0 ? focus : undefined,
            };
          },
          shouldRevalidate: reelShouldRevalidate,
          Component: ReelRoute,
        },
        { path: "/zgodba/:storyId", element: <div>Zgodba</div> },
      ],
      {
        initialEntries: [
          {
            pathname: "/utrinki",
            search: `?zgodba=${alreadySeen.id}`,
            state: { utrinkiSync: true },
          },
        ],
      },
    );

    renderRouter(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(
        document
          .querySelector("[data-feed-index='0']")
          ?.getAttribute("data-story-id"),
      ).toBe(String(shown.id));
    });

    window.history.pushState(null, "", `/zgodba/${shown.id}`);
    await act(async () => {
      await router.navigate(`/zgodba/${shown.id}`);
    });
    expect(screen.getByText("Zgodba")).toBeTruthy();

    await act(async () => {
      await router.navigate(-1);
    });

    await waitFor(() => {
      expect(
        document
          .querySelector("[data-feed-index='0']")
          ?.getAttribute("data-story-id"),
      ).toBe(String(shown.id));
    });
    expect(
      document
        .querySelector("[data-feed-index='0']")
        ?.getAttribute("data-story-id"),
    ).not.toBe(String(later.id));
  });

  it("after a second refresh, opens the next unseen card again", async () => {
    vi.spyOn(performance, "getEntriesByType").mockImplementation((type) => {
      if (type !== "navigation") return [];
      return [{ type: "reload" } as PerformanceNavigationTiming];
    });
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    const [alreadySeen, shown, later] = source.stories;
    localStorage.setItem(
      UTRINKI_KEYS.seen,
      JSON.stringify({
        [String(alreadySeen.id)]: {
          seenAt: Date.now(),
          updatedAt: alreadySeen.updatedAt,
        },
      }),
    );
    function ReelRoute() {
      const loaded = useLoaderData() as ReturnType<typeof pageOf>;
      return <UtrinkiFeed page={loaded} />;
    }
    function routerOn(storyId: number) {
      return createMemoryRouter(
        [
          {
            path: "/utrinki",
            loader({ request }) {
              const focus = Number(
                new URL(request.url).searchParams.get("zgodba"),
              );
              return {
                ...pageOf([alreadySeen, shown, later], false),
                stories: [alreadySeen, shown, later].map((story) => ({
                  ...story,
                })),
                focus:
                  Number.isSafeInteger(focus) && focus > 0 ? focus : undefined,
              };
            },
            shouldRevalidate: reelShouldRevalidate,
            Component: ReelRoute,
          },
          { path: "/zgodba/:storyId", element: <div>Zgodba</div> },
        ],
        {
          initialEntries: [
            {
              pathname: "/utrinki",
              search: `?zgodba=${storyId}`,
              state: { utrinkiSync: true },
            },
          ],
        },
      );
    }

    const firstRouter = routerOn(alreadySeen.id);
    const first = renderRouter(<RouterProvider router={firstRouter} />);
    await waitFor(() => {
      expect(
        document
          .querySelector("[data-feed-index='0']")
          ?.getAttribute("data-story-id"),
      ).toBe(String(shown.id));
    });

    window.history.pushState(null, "", `/zgodba/${shown.id}`);
    await act(async () => {
      await firstRouter.navigate(`/zgodba/${shown.id}`);
    });
    first.unmount();
    // A real second F5 evaluates the module again and clears the in-memory flag.
    resetDocumentNavigationForTests();
    window.history.pushState(null, "", "/utrinki");

    renderRouter(<RouterProvider router={routerOn(shown.id)} />);
    await waitFor(() => {
      expect(
        document
          .querySelector("[data-feed-index='0']")
          ?.getAttribute("data-story-id"),
      ).toBe(String(later.id));
    });
  });

  it("does not bring back a seen mark another tab removed", async () => {
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    const [first, pruned, third] = source.stories;
    localStorage.setItem(
      UTRINKI_KEYS.seen,
      JSON.stringify({
        [String(pruned.id)]: {
          seenAt: Date.now(),
          updatedAt: pruned.updatedAt,
        },
      }),
    );
    renderFeed(pageOf([first, pruned, third], false));
    await waitFor(() => {
      expect(storedSeen()[String(first.id)]).toBeTruthy();
    });

    const kept = {
      [String(first.id)]: storedSeen()[String(first.id)],
    };
    act(() => {
      localStorage.setItem(UTRINKI_KEYS.seen, JSON.stringify(kept));
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: UTRINKI_KEYS.seen,
          newValue: JSON.stringify(kept),
        }),
      );
    });
    act(() => showCard(1));

    await waitFor(() => {
      expect(
        storedSeen()[String(third.id)] ?? storedSeen()[String(first.id)],
      ).toBeTruthy();
    });
    expect(storedSeen()[String(pruned.id)]).toBeUndefined();
  });

  it("does not reload the reel when back only changes the story query", async () => {
    const source = fixtureUtrinkiPage({ category: "aktualno", page: 0 });
    const stories = source.stories.slice(0, 3);
    const [first, second] = stories;
    let loads = 0;
    function ReelRoute() {
      const loaded = useLoaderData() as ReturnType<typeof pageOf>;
      return (
        <>
          <LocationEcho />
          <UtrinkiFeed page={loaded} />
        </>
      );
    }
    const router = createMemoryRouter(
      [
        {
          path: "/utrinki",
          loader({ request }) {
            loads += 1;
            const focus = Number(
              new URL(request.url).searchParams.get("zgodba"),
            );
            return {
              ...pageOf(stories, false),
              stories: stories.map((story) => ({ ...story })),
              focus,
            };
          },
          shouldRevalidate: reelShouldRevalidate,
          Component: ReelRoute,
        },
      ],
      {
        initialEntries: [
          `/utrinki?zgodba=${first.id}`,
          `/utrinki?zgodba=${second.id}`,
        ],
        initialIndex: 1,
      },
    );

    renderRouter(<RouterProvider router={router} />);

    await waitFor(() => {
      expect(counterText()).toContain(second.title);
    });
    const loadsAfterOpen = loads;

    await act(async () => {
      await router.navigate(-1);
    });

    await waitFor(() => {
      expect(counterText()).toContain(first.title);
    });
    expect(loads).toBe(loadsAfterOpen);
    expect(counterText()).not.toMatch(/Sklop 1 od/);
  });
});
