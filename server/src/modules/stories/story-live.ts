// Live stories (owner, 2027-01-01; PRD §8.1): every open row, viewer and
// comments sheet follows likes, views, comments and stories coming or going
// as they happen. Published after the response, so no request waits for
// Pusher; a lost event only leaves a page a little behind.
import type { Types } from "mongoose";

import { afterResponse } from "../../lib/after-response.js";
import { realtime } from "../../lib/drivers/realtime.js";
import { Story } from "./story.model.js";

/** Public: guests watch stories too. */
export const STORIES_CHANNEL = "public-stories";

/** A story's likes, views or comments changed. Its counts ride along, so a
 * home page of rows follows without asking the API on every view; its
 * comments and viewers are asked again only where they are open. */
export function storyChanged(storyId: Types.ObjectId): void {
  afterResponse(
    "publish story.updated",
    async () => {
      const s = await Story.findById(storyId)
        .select("storeId likeCount viewCount commentCount")
        .lean();
      if (!s) return;
      await realtime().publish(STORIES_CHANNEL, "story.updated", {
        id: s._id.toHexString(),
        storeId: s.storeId.toHexString(),
        likeCount: s.likeCount,
        viewCount: s.viewCount,
        commentCount: s.commentCount,
      });
    },
    { story: storyId },
  );
}

/** What the rows show changed: a store's story came, went or was edited, or
 * its highlights changed; no store: a new generated batch. */
export function storiesChanged(storeId?: Types.ObjectId): void {
  afterResponse("publish stories.updated", () =>
    realtime().publish(STORIES_CHANNEL, "stories.updated", {
      storeId: storeId?.toHexString() ?? null,
    }),
  );
}
