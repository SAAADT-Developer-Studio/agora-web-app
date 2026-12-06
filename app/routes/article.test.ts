import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clanekCacheControl } from "~/lib/articleClusterLookup";
import { loader } from "~/routes/article";

const execute = vi.fn<(statement: SQL) => Promise<{ rows: unknown[] }>>();
const findClusterForClanek = vi.fn();
const resolveClanekArchive = vi.fn();
const env = {
  CLANEK_REDIRECT_PERCENT: "0",
  CLANEK_REDIRECT_SCOPE: "one_story",
};

vi.mock("~/lib/appContext", () => ({
  getAppContext: () => ({
    db: { execute },
    measurer: {
      time: async (_label: string, fn: () => Promise<unknown>) => fn(),
    },
    cloudflare: { env },
  }),
}));

vi.mock("~/lib/articleClusterLookup", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/lib/articleClusterLookup")>()),
  findClusterForClanek: (...args: unknown[]) => findClusterForClanek(...args),
  resolveClanekArchive: (...args: unknown[]) => resolveClanekArchive(...args),
}));

type LoaderArgs = Parameters<typeof loader>[0];

function load(articleId: string, category = "politika", search = "") {
  return loader({
    params: { articleId, category },
    context: {},
    url: new URL(`https://vidik.si/${category}/clanek/${articleId}${search}`),
  } as unknown as LoaderArgs);
}

async function thrownResponse(result: ReturnType<typeof load>) {
  try {
    await result;
  } catch (error) {
    if (error instanceof Response) return error;
    throw error;
  }
  throw new Error("Expected the loader to throw a Response");
}

const singleStory = {
  story_id: 7,
  category: "politika",
  resolution: "one_story",
};

beforeEach(() => {
  env.CLANEK_REDIRECT_PERCENT = "0";
  env.CLANEK_REDIRECT_SCOPE = "one_story";
  execute.mockReset();
  findClusterForClanek.mockReset().mockResolvedValue({
    id: 5,
    title: "Arhivska zgodba",
    articleClusters: [],
  });
  resolveClanekArchive.mockReset().mockResolvedValue({
    archived: true,
    newerClusterDegraded: false,
    newerClusterPath: null,
  });
});

describe("clanek redirects", () => {
  it("renders the legacy page with no mapping read at zero percent", async () => {
    const result = await load("stara-zgodba");
    expect(result.data.cluster.id).toBe(5);
    expect(new Headers(result.init?.headers).get("Cache-Control")).toBe(
      clanekCacheControl(true),
    );
    expect(execute).not.toHaveBeenCalled();
  });

  it.each([
    { key: "82", column: "cluster_id", value: 82 },
    { key: "0082", column: "slug", value: "0082" },
    { key: "stara-zgodba", column: "slug", value: "stara-zgodba" },
  ])(
    "looks up $key by $column and goes straight to the surviving story",
    async ({ key, column, value }) => {
      env.CLANEK_REDIRECT_PERCENT = "100";
      execute
        .mockResolvedValueOnce({ rows: [singleStory] })
        .mockResolvedValueOnce({ rows: [{ id: 9 }] });

      const response = await thrownResponse(
        load(key, "politika", "?utm_source=archive"),
      );
      expect(response.status).toBe(301);
      expect(response.headers.get("Location")).toBe(
        "/zgodba/9?utm_source=archive",
      );
      expect(response.headers.get("Cache-Control")).toBe(
        "public, max-age=300, s-maxage=300",
      );
      const query = new PgDialect().sqlToQuery(execute.mock.calls[0][0]);
      expect(query.sql).toContain(`WHERE ${column} = $1`);
      expect(query.params).toEqual([value]);
      expect(findClusterForClanek).not.toHaveBeenCalled();
    },
  );

  it("includes split clusters only in the matched or all scope", async () => {
    env.CLANEK_REDIRECT_PERCENT = "100";
    execute.mockResolvedValueOnce({
      rows: [{ ...singleStory, resolution: "majority" }],
    });
    const splitResult = await load("split");
    expect(splitResult.data.cluster.id).toBe(5);
    expect(splitResult.data.relatedStoryPath).toBe("/zgodba/7");
    expect(execute).toHaveBeenCalledTimes(1);

    env.CLANEK_REDIRECT_SCOPE = "matched";
    execute
      .mockResolvedValueOnce({
        rows: [{ ...singleStory, resolution: "majority" }],
      })
      .mockResolvedValueOnce({ rows: [{ id: 7 }] });
    expect((await thrownResponse(load("split"))).headers.get("Location")).toBe(
      "/zgodba/7",
    );
  });

  it.each([
    { own: "kultura", requested: "sport", location: "/kultura" },
    { own: "unknown", requested: "sport", location: "/sport" },
    { own: null, requested: "unknown", location: "/" },
  ])(
    "uses $location as a fallback for a missing live story",
    async ({ own, requested, location }) => {
      env.CLANEK_REDIRECT_PERCENT = "100";
      env.CLANEK_REDIRECT_SCOPE = "all";
      execute
        .mockResolvedValueOnce({ rows: [{ ...singleStory, category: own }] })
        .mockResolvedValueOnce({ rows: [] });
      const response = await thrownResponse(load("archived", requested));
      expect(response.status).toBe(301);
      expect(response.headers.get("Location")).toBe(location);
    },
  );

  it("uses the memberships when a legacy cluster has no backfill row", async () => {
    env.CLANEK_REDIRECT_PERCENT = "100";
    execute
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [singleStory] })
      .mockResolvedValueOnce({ rows: [{ id: 7 }] });
    const response = await thrownResponse(load("unmapped"));
    expect(response.headers.get("Location")).toBe("/zgodba/7");
    expect(execute).toHaveBeenCalledTimes(3);
    expect(findClusterForClanek).not.toHaveBeenCalled();
  });

  it("leaves a legacy URL at 404 when neither the map nor the cluster exists", async () => {
    env.CLANEK_REDIRECT_PERCENT = "100";
    env.CLANEK_REDIRECT_SCOPE = "all";
    execute.mockResolvedValue({ rows: [] });
    findClusterForClanek.mockResolvedValue(undefined);
    expect((await thrownResponse(load("missing"))).status).toBe(404);
  });

  it("uses a short-lived legacy response when the map is unreadable", async () => {
    env.CLANEK_REDIRECT_PERCENT = "100";
    execute.mockRejectedValueOnce(new Error("permission denied"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const result = await load("archived");
      expect(result.data.cluster.id).toBe(5);
      expect(new Headers(result.init?.headers).get("Cache-Control")).toBe(
        clanekCacheControl(true, true),
      );
    } finally {
      warn.mockRestore();
    }
  });
});
