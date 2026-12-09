import { useEffect, useRef, useState } from "react";
import { Form, useLocation, useNavigate, useNavigation } from "react-router";
import { LoaderCircle, Search, X } from "lucide-react";
import { SEARCH_QUERY_MAX, searchWords } from "~/lib/services/search";
import { cn } from "~/lib/utils";

export const SEARCH_PATH = "/iskanje";
export const SORT_PARAM = "razvrsti";
export const SORT_NEWEST = "najnovejse";

/** Pause after the last keystroke before searching. */
const TYPE_DEBOUNCE_MS = 300;

/** Navigation state that asks the next header to keep the caret in the field. */
type SearchState = { focusSearch?: boolean } | null;

function wantsFocus(state: unknown) {
  return (
    typeof state === "object" &&
    state !== null &&
    "focusSearch" in state &&
    state.focusSearch === true
  );
}

export function searchHref(text: string, newest: boolean) {
  const params = new URLSearchParams();
  if (text.trim()) params.set("q", text.trim());
  if (newest) params.set(SORT_PARAM, SORT_NEWEST);
  const search = params.toString();
  return search ? `${SEARCH_PATH}?${search}` : SEARCH_PATH;
}

/**
 * Search field in the header. Collapsed it is the search icon; a click grows it
 * into a field (`expanded`), and typing searches `/iskanje` as you go. On
 * `/iskanje` it stays open and mirrors `?q=`.
 *
 * Without JavaScript the icon submits the empty form, which opens `/iskanje`.
 */
export function HeaderSearch({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const location = useLocation();
  const navigation = useNavigation();
  const navigate = useNavigate();
  const onSearchPage = location.pathname === SEARCH_PATH;
  const params = new URLSearchParams(location.search);
  const query = onSearchPage
    ? (params.get("q") ?? "").trim().slice(0, SEARCH_QUERY_MAX)
    : "";
  const newest = onSearchPage && params.get(SORT_PARAM) === SORT_NEWEST;
  const expanded = open || onSearchPage;

  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(query);
  // The query last sent, so Enter and the debounce don't search twice.
  const sent = useRef(query);

  // Back/forward and links change the URL, not the field.
  useEffect(() => {
    sent.current = query;
    if (document.activeElement !== input.current) setText(query);
  }, [query]);

  // Leaving search folds the field away.
  useEffect(() => {
    if (onSearchPage) return;
    setText("");
    sent.current = "";
    onOpenChange(false);
  }, [onSearchPage, onOpenChange]);

  // Focus on arrival: an empty /iskanje, or a header that remounted mid-typing
  // (the reel has its own header).
  const focusOnMount = useRef(
    onSearchPage && (!query || wantsFocus(location.state)),
  );
  useEffect(() => {
    const el = input.current;
    if (!el || !focusOnMount.current) return;
    focusOnMount.current = false;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    const q = text.trim();
    // One letter matches nothing; keep the current results until there's more.
    if (q === sent.current.trim() || (q && searchWords(q).length === 0)) return;
    if (!q && !onSearchPage) return;
    const timer = setTimeout(() => {
      sent.current = q;
      void navigate(searchHref(q, newest), {
        replace: onSearchPage,
        preventScrollReset: onSearchPage,
        state: { focusSearch: true } satisfies SearchState,
      });
    }, TYPE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, expanded, onSearchPage, newest, navigate]);

  const typed = text.trim();
  const pending =
    (navigation.state !== "idle" &&
      navigation.location?.pathname === SEARCH_PATH) ||
    (typed !== sent.current.trim() && searchWords(typed).length > 0);

  const close = () => {
    setText("");
    onOpenChange(false);
  };

  const clear = () => {
    if (text) {
      setText("");
      input.current?.focus();
      if (onSearchPage && query) {
        sent.current = "";
        void navigate(searchHref("", newest), {
          replace: true,
          preventScrollReset: true,
        });
      }
    } else {
      close();
    }
  };

  return (
    <Form
      method="get"
      action={SEARCH_PATH}
      role="search"
      onSubmit={() => {
        sent.current = text.trim();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || onSearchPage) return;
        close();
        input.current?.blur();
      }}
      onBlur={(event) => {
        if (onSearchPage || text.trim()) return;
        if (event.currentTarget.contains(event.relatedTarget)) return;
        onOpenChange(false);
      }}
      className={cn(
        "relative h-9 rounded-full transition-[width,background-color,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
        expanded
          ? "w-full min-w-0 shrink bg-current/[0.07] focus-within:bg-current/[0.1] focus-within:shadow-[0_0_0_2px_rgba(0,132,229,0.55)] md:w-[24rem]"
          : "w-9 shrink-0",
      )}
    >
      {newest && <input type="hidden" name={SORT_PARAM} value={SORT_NEWEST} />}
      <button
        type="submit"
        aria-label={expanded ? "Išči" : "Iskanje"}
        title="Iskanje"
        tabIndex={expanded ? -1 : 0}
        onClick={(event) => {
          if (expanded) {
            if (!text.trim()) event.preventDefault();
            input.current?.focus();
            return;
          }
          event.preventDefault();
          onOpenChange(true);
          // Synchronous, so mobile browsers open the keyboard.
          input.current?.focus();
        }}
        className={cn(
          "absolute inset-y-0 left-0 z-10 grid size-9 place-items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-current/50 focus-visible:outline-none",
          !expanded && "hover:bg-current/10",
          onSearchPage && !open && "text-[#0074cc] dark:text-[#4aa8ff]",
        )}
      >
        {pending ? (
          <LoaderCircle className="size-[18px] animate-spin" aria-hidden />
        ) : (
          <Search className={expanded ? "size-[18px]" : "size-5"} aria-hidden />
        )}
      </button>
      <label htmlFor="header-search-q" className="sr-only">
        Išči po zgodbah
      </label>
      <input
        id="header-search-q"
        ref={input}
        name="q"
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onFocus={() => onOpenChange(true)}
        tabIndex={expanded ? 0 : -1}
        maxLength={SEARCH_QUERY_MAX}
        autoComplete="off"
        enterKeyHint="search"
        placeholder="Išči po zgodbah"
        className={cn(
          "placeholder:text-surface-text/45 size-full min-w-0 rounded-full bg-transparent pr-9 pl-9 text-[15px] transition-opacity duration-200 outline-none [&::-webkit-search-cancel-button]:hidden",
          expanded ? "opacity-100 delay-100" : "pointer-events-none opacity-0",
        )}
      />
      {expanded && (text || !onSearchPage) && (
        <button
          type="button"
          onClick={clear}
          aria-label={text ? "Počisti iskanje" : "Zapri iskanje"}
          className="header-search-pop text-surface-text/60 hover:text-surface-text absolute inset-y-0 right-0 grid size-9 place-items-center rounded-full transition-colors hover:bg-current/10 focus-visible:ring-2 focus-visible:ring-current/50 focus-visible:outline-none"
        >
          <X className="size-4" aria-hidden />
        </button>
      )}
    </Form>
  );
}
