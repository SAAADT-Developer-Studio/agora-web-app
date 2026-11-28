import type { Route } from "./+types/saved-stories";
import { getAppContext } from "~/lib/appContext";
import { UNINDEXED_ROBOTS } from "~/lib/seo/unindexed";
import { hydrateUtrinkiStories } from "~/lib/utrinki/load";
import { parseSavedIds } from "~/lib/utrinki/model";

/**
 * GET `?ids=1,2,3`: current data for stories saved on a device. Saves live in
 * localStorage, so `/shranjeno` asks for fresh titles, photos and bias here.
 * Ids that no longer resolve (merged, emptied) are left out; the page falls
 * back to the saved snapshot for those.
 */
export async function loader({ request, context }: Route.LoaderArgs) {
  const ids = parseSavedIds(new URL(request.url).searchParams.get("ids"));
  const headers = { "X-Robots-Tag": UNINDEXED_ROBOTS };
  if (ids.length === 0) {
    return Response.json(
      { stories: [] },
      { headers: { ...headers, "Cache-Control": "max-age=300" } },
    );
  }
  try {
    const { db, measurer } = getAppContext(context);
    const stories = await measurer.time("fetchSavedStories", () =>
      hydrateUtrinkiStories(db, ids),
    );
    return Response.json(
      { stories },
      { headers: { ...headers, "Cache-Control": "max-age=60, s-maxage=60" } },
    );
  } catch (error) {
    console.error(error);
    return Response.json(
      { error: true },
      { status: 500, headers: { ...headers, "Cache-Control": "no-store" } },
    );
  }
}
