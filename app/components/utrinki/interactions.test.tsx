// @vitest-environment happy-dom
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { SourcesSheet } from "~/components/utrinki/sources-sheet";
import { useLocalStorage } from "~/hooks/use-local-storage";
import { fixtureUtrinkiPage } from "~/lib/utrinki/fixtures";
import type { UtrinkiStory } from "~/lib/utrinki/model";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function withRouter(node: ReactNode) {
  return <MemoryRouter>{node}</MemoryRouter>;
}

const base = fixtureUtrinkiPage({ category: "aktualno", page: 0 }).stories[0];

function storyWith(count: number, left = 11): UtrinkiStory {
  return {
    ...base,
    articles: base.articles.slice(0, count),
    bias: { ...base.bias, left },
  };
}

describe("utrinki sources sheet", () => {
  it("tags the direct publisher link and captures primary and middle clicks", () => {
    const capture = vi.fn();
    vi.stubGlobal("posthog", { capture });
    const story = storyWith(1);
    const article = {
      ...story.articles[0],
      url: "https://publisher.example/story?id=42&utm_source=old#details",
    };
    render(
      withRouter(
        <SourcesSheet
          story={{ ...story, articles: [article] }}
          onClose={() => undefined}
          onOpenStory={() => undefined}
        />,
      ),
    );

    const link = screen.getByRole("link", {
      name: (name) => name.includes(article.title),
    });
    expect(link.getAttribute("href")).toBe(
      "https://publisher.example/story?id=42&utm_source=vidik&utm_medium=referral#details",
    );
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener");
    expect(link.getAttribute("referrerpolicy")).toBe("strict-origin");

    // Cancel the test navigation after the click reaches the dialog's React handlers.
    document.addEventListener("click", (event) => event.preventDefault(), {
      once: true,
    });
    fireEvent.click(link);
    const properties = {
      outlet_key: article.providerKey,
      article_id: article.id,
      article_url: article.url,
      source: "utrinki",
    };
    expect(capture).toHaveBeenCalledExactlyOnceWith(
      "outbound_article_click",
      properties,
    );

    fireEvent(link, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
    fireEvent(link, new MouseEvent("auxclick", { bubbles: true, button: 2 }));
    expect(capture).toHaveBeenCalledTimes(2);
    expect(capture).toHaveBeenLastCalledWith(
      "outbound_article_click",
      properties,
    );
  });

  it("resets the filter when the sheet is swiped closed", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      withRouter(
        <SourcesSheet
          story={storyWith(6, 0)}
          onClose={onClose}
          onOpenStory={() => undefined}
        />,
      ),
    );

    const dialog = screen.getByRole("dialog");
    const left = screen.getByRole("button", { name: "Levo 0" });
    expect((left as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "+ 2 članka" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Center 5" }));
    expect(
      screen
        .getByRole("button", { name: "Center 5" })
        .getAttribute("aria-pressed"),
    ).toBe("true");

    const handle = dialog.querySelector("[data-sheet-handle]");
    await act(async () => {
      handle?.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, clientY: 40 }),
      );
      window.dispatchEvent(
        new PointerEvent("pointerup", { bubbles: true, clientY: 160 }),
      );
    });

    expect(onClose).toHaveBeenCalled();
    expect(
      screen
        .getByRole("button", { name: "Vsi 24" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen
        .getByRole("button", { name: "Center 5" })
        .getAttribute("aria-pressed"),
    ).toBe("false");

    screen.getByRole("button", { name: "Zapri" }).focus();
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("pluralises the hidden-article control", () => {
    const cases: [number, string][] = [
      [5, "+ 1 članek"],
      [7, "+ 3 članki"],
      [8, "+ 4 članki"],
      [9, "+ 5 člankov"],
    ];
    for (const [count, label] of cases) {
      cleanup();
      render(
        withRouter(
          <SourcesSheet
            story={storyWith(count)}
            onClose={() => undefined}
            onOpenStory={() => undefined}
          />,
        ),
      );
      expect(screen.getByRole("button", { name: label })).toBeTruthy();
    }
  });
});

function StorageProbe() {
  const [value, setValue] = useLocalStorage("probe-quota", "a");
  return (
    <button type="button" onClick={() => setValue("b")}>
      {value}
    </button>
  );
}

describe("useLocalStorage quota", () => {
  it("keeps the in-memory value when setItem throws", async () => {
    const user = userEvent.setup();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    render(<StorageProbe />);
    await user.click(screen.getByRole("button", { name: "a" }));
    expect(screen.getByRole("button", { name: "b" })).toBeTruthy();
  });
});
