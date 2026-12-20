// Written from PRD §7.3.
export type FavoriteList = {
  id: string;
  name: string;
  isDefault: boolean;
  /** Newest first. */
  productIds: string[];
};
