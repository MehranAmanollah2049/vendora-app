import { useCategories } from "~/modules/categories/queries";
import type { Category } from "~/modules/categories/types";

function find(tree: Category[], slug: string): Category | undefined {
  for (const category of tree) {
    const found =
      category.slug === slug ? category : find(category.children, slug);
    if (found) return found;
  }
}

/** A category's name in the page's language: the tray keeps the one of the
 * language it was picked in (`kept`). */
export function useLeafName(slug: string | undefined, kept: string): string {
  const { data } = useCategories();
  return (slug && data && find(data, slug)?.name) || kept;
}
