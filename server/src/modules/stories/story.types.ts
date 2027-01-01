import type { PublicProductCard } from "../catalog/product-card.types.js";
import type { StoryFields, StoryStyle } from "./story.model.js";

/** The store a ring stands for (PRD §7.3). */
export type PublicStoryStore = {
  id: string;
  slug: string;
  name: string;
  logo: string | null;
  isPlatform: boolean;
};

export type PublicStory = {
  id: string;
  kind: StoryFields["kind"];
  media: string;
  /** A video's 480p copy; `null` for photos and older videos. */
  mediaLow: string | null;
  durationMs: number | null;
  caption: string | null;
  style: StoryStyle | null;
  /** Tagged products still approved with an active offer in stock. */
  products: PublicProductCard[];
  commentCount: number;
  createdAt: string;
};

/** The store's own story: the counts only its seller sees. */
export type OwnStory = PublicStory & {
  likeCount: number;
  viewCount: number;
  clickCount: number;
};

/** One store in the row, its live stories oldest first. */
export type PublicStoryRing<S = PublicStory> = {
  store: PublicStoryStore;
  stories: S[];
};

/** `GET /me/stories`: what the signed-in person watched and liked. */
export type MyStories = { seen: string[]; liked: string[] };

export type PublicStoryComment = {
  id: string;
  /** A reply's top-level comment; `null` for a top-level one. */
  parentId: string | null;
  body: string;
  createdAt: string;
  author: {
    id: string;
    name: string;
    avatarUrl: string | null;
    /** The store's own reply: its name and logo stand in for the person. */
    seller: boolean;
    isPlatform: boolean;
  };
  /** A top-level comment's replies, oldest first (none on a reply). */
  replies: PublicStoryComment[];
  likeCount: number;
  /** Its author changed the text. */
  edited: boolean;
};

export type StoryViewer = {
  name: string;
  avatarUrl: string | null;
  liked: boolean;
  at: string;
};

export type PublicHighlight = {
  id: string;
  title: string;
  stories: PublicStory[];
  /** The story its ring shows; `null`: the first one. */
  coverId: string | null;
  /** An image its ring shows instead of a story; `null`: a story. */
  coverImage: string | null;
};
