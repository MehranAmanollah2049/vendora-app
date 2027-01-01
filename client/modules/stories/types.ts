// Written from PRD §7.3 (Stories), already in the page's language.
import type { ProductCardData } from "~/modules/products/types";

export type StoryStyle = "spotlight" | "deal" | "fresh" | "pick" | "few";

export type StoryStore = {
  id: string;
  slug: string;
  name: string;
  logo: string | null;
  isPlatform: boolean;
};

export type Story = {
  id: string;
  kind: "image" | "video";
  media: string;
  /** A video's 480p copy for slow connections (`mediaOf`); `null` for
   * photos and older videos. */
  mediaLow: string | null;
  durationMs: number | null;
  caption: string | null;
  /** A drawn story about its product; `null`: the seller's own photo or video. */
  style: StoryStyle | null;
  products: ProductCardData[];
  commentCount: number;
  createdAt: string;
};

/** The store's own story, with the counts only its seller sees. */
export type OwnStory = Story & {
  likeCount: number;
  viewCount: number;
  clickCount: number;
};

export type StoryRing<S extends Story = Story> = {
  store: StoryStore;
  stories: S[];
};

/** `GET /me/stories`. */
export type MyStories = { seen: string[]; liked: string[] };

export type StoryComment = {
  id: string;
  body: string;
  createdAt: string;
  /** The comment it answers; replies hang one level deep. */
  parentId: string | null;
  /** Oldest first; always empty on a reply. */
  replies: StoryComment[];
  likeCount: number;
  /** Its author changed the text. */
  edited: boolean;
  author: {
    id: string;
    name: string;
    avatarUrl: string | null;
    seller: boolean;
    isPlatform: boolean;
  };
};

export type StoryViewer = {
  name: string;
  avatarUrl: string | null;
  liked: boolean;
  at: string;
};

export type Highlight = {
  id: string;
  title: string;
  stories: Story[];
  /** The story its ring shows; `null`: the first one. */
  coverId: string | null;
  /** An image its ring shows instead of a story (the store's logo). */
  coverImage: string | null;
};

/** The seller's own, empty ones too. */
export type OwnHighlight = {
  id: string;
  title: string;
  storyIds: string[];
  /** The picked cover story, if it still shows. */
  coverId: string | null;
  coverImage: string | null;
  /** The story its store page circle shows; `null` when it has none. */
  cover: Story | null;
};

export type NewStory = {
  media: string;
  mediaLow?: string;
  kind: Story["kind"];
  durationMs?: number;
  caption?: string;
  productIds?: string[];
};
