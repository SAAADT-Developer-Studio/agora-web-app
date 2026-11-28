import { sql } from "drizzle-orm";
import { z } from "zod";
import { story } from "~/drizzle/schema";
import { getAppContext } from "~/lib/appContext";
import type { Database } from "~/lib/db";
import {
  UTRINKI_LIKE_READER_HEADER,
  type StoryLike,
} from "~/lib/utrinki/likes";
import type { Route } from "./+types/utrinki-likes";

const LikeRequest = z.object({
  storyId: z.coerce.number().int().positive().max(2_147_483_647),
  readerId: z.uuid().nullable(),
});

function likeResponse(state: StoryLike | undefined) {
  const init = { headers: { "Cache-Control": "private, no-store" } };
  return state
    ? Response.json(state, init)
    : new Response(null, { ...init, status: 404 });
}

function readRequest({ params, request }: Route.LoaderArgs) {
  const parsed = LikeRequest.safeParse({
    storyId: params.storyId,
    readerId:
      request.headers.get(UTRINKI_LIKE_READER_HEADER)?.toLowerCase() ?? null,
  });
  if (!parsed.success) throw new Response(null, { status: 400 });

  return parsed.data;
}

async function readLike(
  db: Pick<Database, "execute">,
  storyId: number,
  readerId: string | null,
) {
  const { rows } = await db.execute<StoryLike>(sql`
    SELECT count(*)::int AS count,
           coalesce(bool_or(reader_id = ${readerId}::uuid), false) AS liked
    FROM story_like
    WHERE story_id = ${storyId}
    HAVING EXISTS (SELECT 1 FROM ${story} WHERE ${story.id} = ${storyId})
  `);
  return rows[0];
}

export async function loader(args: Route.LoaderArgs) {
  const { storyId, readerId } = readRequest(args);
  const { db } = getAppContext(args.context);
  // The reader's saved reaction needs a fresh read through Hyperdrive.
  const state = await db.transaction((tx) => readLike(tx, storyId, readerId), {
    accessMode: "read only",
  });
  return likeResponse(state);
}

export async function action(args: Route.ActionArgs) {
  const { method } = args.request;
  if (method !== "PUT" && method !== "DELETE") {
    return new Response(null, {
      status: 405,
      headers: { Allow: "GET, PUT, DELETE" },
    });
  }

  const { storyId, readerId } = readRequest(args);
  if (!readerId) return new Response(null, { status: 400 });

  const { db } = getAppContext(args.context);
  const state = await db.transaction(async (tx) => {
    await tx.execute(
      method === "PUT"
        ? sql`
            INSERT INTO story_like (story_id, reader_id)
            SELECT ${story.id}, ${readerId}::uuid FROM ${story}
            WHERE ${story.id} = ${storyId} FOR KEY SHARE
            ON CONFLICT (story_id, reader_id) DO NOTHING
          `
        : sql`
            DELETE FROM story_like
            WHERE story_id = ${storyId} AND reader_id = ${readerId}::uuid
          `,
    );
    return readLike(tx, storyId, readerId);
  });
  return likeResponse(state);
}
