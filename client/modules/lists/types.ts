// Written from PRD §7.3.
export type FavoriteList = {
  id: string;
  name: string;
  isDefault: boolean;
  /** Newest first. */
  productIds: string[];
  /** Up to 4 product photos, newest first. */
  previews: string[];
};
