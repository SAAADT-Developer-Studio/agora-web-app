import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";
import type { Database } from "~/lib/db";
import {
  fetchTopicStories,
  topicStoriesQuery,
  toTopicStory,
  type RawTopicStoryRow,
} from "~/lib/services/topicStories";

const row: RawTopicStoryRow = {
  story_id: 19594,
  title: "Eksplozija na bankomatu &quot;v središču&quot;",
  last_article_published_at: "2026-12-01 08:30:00+00",
  distance: 0.2871,
  article_count: 9,
  provider_count: 7,
  image: "https://example.si/bankomat.jpg",
};

const toSql = (storyId: number) =>
  new PgDialect().sqlToQuery(topicStoriesQuery(storyId));

describe("toTopicStory", () => {
  it("turns a match into a story link with its similarity", () => {
    expect(toTopicStory(row)).toEqual({
      to: "/zgodba/19594",
      storyId: 19594,
      title: 'Eksplozija na bankomatu "v središču"',
      image: "https://example.si/bankomat.jpg",
      numberOfArticles: 9,
      providerCount: 7,
      lastPublishedAt: "2026-12-01T08:30:00.000Z",
      similarity: 0.71,
    });
  });

  it("leaves out anything that is not a web image", () => {
    expect(toTopicStory({ ...row, image: null }).image).toBeNull();
    expect(toTopicStory({ ...row, image: "/slika.jpg" }).image).toBeNull();
  });
});

describe("topicStoriesQuery", () => {
  it("repeats the HNSW index's expression and predicate exactly", () => {
    // Definition: agora, packages/database/schema.py, ix_article_embedding_hnsw.
    // Anything else makes Postgres scan every article instead.
    const { sql } = toSql(7);
    expect(sql).toContain("order by a.embedding::halfvec(768) <=> (");
    expect(sql).toMatch(
      /where a\.published_at >= '2026-09-01'\s+and array_length\(a\.embedding, 1\) = 768\s+order by/,
    );
  });

  it("binds the story id as a parameter", () => {
    const { sql, params } = toSql(28442);
    expect(params.filter((param) => param === 28442)).toHaveLength(2);
    expect(sql).not.toContain("28442");
  });
});

describe("fetchTopicStories", () => {
  it("caps the search and keeps it read-only", async () => {
    const statements: string[] = [];
    const execute = vi.fn(
      async (query: ReturnType<typeof topicStoriesQuery>) => {
        statements.push(new PgDialect().sqlToQuery(query).sql.trim());
        return { rows: statements.length === 2 ? [row] : [] };
      },
    );
    const transaction = vi.fn(
      (run: (tx: { execute: typeof execute }) => unknown) => run({ execute }),
    );

    const stories = await fetchTopicStories(
      { transaction } as unknown as Database,
      7,
    );

    expect(stories.map((s) => s.storyId)).toEqual([19594]);
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      accessMode: "read only",
    });
    expect(statements[0]).toBe("set local statement_timeout = 3000");
    expect(statements[1]).toMatch(/^with center as/);
  });
});
