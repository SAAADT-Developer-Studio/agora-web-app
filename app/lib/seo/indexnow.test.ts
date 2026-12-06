import { describe, expect, it, vi } from "vitest";
import {
  buildIndexNowPayload,
  matchIndexNowKeyResponse,
  parseIndexNowKey,
  submitIndexNowUrls,
} from "./indexnow";
import { buildRssItems, rssFeedXml } from "./rss";
import type { ArticleType } from "~/lib/services/ranking";

describe("indexnow", () => {
  it("validates keys and matches the host verification file", async () => {
    expect(parseIndexNowKey(undefined)).toBeNull();
    expect(parseIndexNowKey("short")).toBeNull();
    expect(parseIndexNowKey("bad/key!")).toBeNull();
    expect(parseIndexNowKey("abcd1234efgh5678")).toBe("abcd1234efgh5678");

    const miss = matchIndexNowKeyResponse("/other.txt", "abcd1234efgh5678");
    expect(miss).toBeNull();

    const hit = matchIndexNowKeyResponse(
      "/abcd1234efgh5678.txt",
      "abcd1234efgh5678",
    );
    expect(hit?.status).toBe(200);
    expect(await hit?.text()).toBe("abcd1234efgh5678");
  });

  it("builds deduplicated same-host payloads and submits via fetch", async () => {
    const payload = buildIndexNowPayload(
      ["/zgodba/1", "https://vidik.si/zgodba/1", "/zgodba/2", "https://evil.test/x"],
      "abcd1234efgh5678",
    );
    expect(payload).toEqual({
      host: "vidik.si",
      key: "abcd1234efgh5678",
      keyLocation: "https://vidik.si/abcd1234efgh5678.txt",
      urlList: ["https://vidik.si/zgodba/1", "https://vidik.si/zgodba/2"],
    });

    const mockFetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    const res = await submitIndexNowUrls(
      ["/zgodba/1"],
      "abcd1234efgh5678",
      mockFetch as unknown as typeof fetch,
    );
    expect(res).toEqual({ submitted: 1, status: 200 });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("no-ops cleanly when key is unset", async () => {
    const mockFetch = vi.fn();
    const res = await submitIndexNowUrls(
      ["/zgodba/1"],
      undefined,
      mockFetch as unknown as typeof fetch,
    );
    expect(res).toEqual({ submitted: 0 });
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

function sampleArticle(id: number): ArticleType {
  return {
    id: String(id),
    title: `Zgodba & novica ${id}\u200b`,
    image: { src: `https://images.example/${id}.jpg`, alt: "" },
    tags: ["politika"],
    biasDistribution: {
      leftPercent: 40,
      centerPercent: 20,
      rightPercent: 40,
      leftCount: 2,
      centerCount: 1,
      rightCount: 2,
      totalCount: 5,
    },
    numberOfArticles: 5,
    providerKeys: ["a", "b", "c"],
    to: `/zgodba/${id}`,
    lastPublishedAt: "2026-12-06T12:00:00.000Z",
  } as ArticleType;
}

describe("rss feed", () => {
  it("deduplicates stories, sanitizes titles, and emits valid RSS 2.0 XML", () => {
    const items = buildRssItems(
      [[sampleArticle(1), sampleArticle(2)], [sampleArticle(1)]],
      10,
    );
    expect(items).toHaveLength(2);
    expect(items[0].title).toBe("Zgodba & novica 1");
    expect(items[0].link).toBe("https://vidik.si/zgodba/1");
    expect(items[0].imageUrl).toBe("https://images.example/1.jpg");

    const xml = rssFeedXml({
      items,
      lastBuildDate: new Date("2026-12-06T12:00:00.000Z"),
    });
    expect(xml).toContain('xmlns:media="http://search.yahoo.com/mrss/"');
    expect(xml).toContain("<title>Zgodba &amp; novica 1</title>");
    expect(xml).toContain('<media:content url="https://images.example/1.jpg" medium="image"/>');
    expect(xml).toContain("leva 40 %, center 20 %, desna 40 %");
  });
});
