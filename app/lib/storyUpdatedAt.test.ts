import { describe, expect, it } from "vitest";
import { newestPublishedAt } from "~/lib/services/ranking";
import { storyRowUpdatedAt } from "~/lib/storyUpdatedAt";
import { toUtrinkiStory, type UtrinkiMember } from "~/lib/utrinki/model";

describe("story row clock", () => {
  it("matches the reel and ignores a newer member article", () => {
    const row = "2026-08-20T08:00:00.000Z";
    const member: UtrinkiMember = {
      id: 1,
      title: "Naslov",
      url: "https://example.com/1",
      publishedAt: "2026-11-01T00:00:00.000Z",
      summary: null,
      imageUrls: null,
      categories: ["politika"],
      newsProvider: {
        key: "delo",
        name: "Delo",
        biasRating: "center",
        rank: 1,
      },
    };
    const story = toUtrinkiStory({
      id: 7,
      title: "Naslov",
      lastArticlePublishedAt: row,
      bullets: [],
      members: [member],
    });

    expect(storyRowUpdatedAt(row)).toBe("2026-08-20T08:00:00.000Z");
    expect(story?.updatedAt).toBe(storyRowUpdatedAt(row));
    expect(newestPublishedAt([member])).not.toBe(story?.updatedAt);
  });
});
