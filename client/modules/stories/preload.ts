import { mediaOf } from "./media";
import type { Story } from "./types";

const loads = new Map<string, Promise<void>>();

/** Loads a story's photo or the start of its video into the browser's cache
 * (PRD §4.26): nothing loads before someone opens a story, then each story
 * loads the next. Resolves when it can show, or after 4 s whatever happens. */
export function preloadStory(story: Story | undefined): Promise<void> {
  if (!story) return Promise.resolve();
  let load = loads.get(story.id);
  if (!load) {
    load = new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, 4000);
      if (story.kind === "video") {
        const video = document.createElement("video");
        video.preload = "auto";
        video.muted = true;
        video.onloadeddata = done;
        video.onerror = done;
        video.src = mediaOf(story);
      } else {
        const image = new Image();
        image.onload = done;
        image.onerror = done;
        image.src = story.media;
      }
    });
    loads.set(story.id, load);
  }
  return load;
}
