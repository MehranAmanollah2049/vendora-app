// Written from PRD §7.3, already in the page's language.
import type { ProductCardData } from "~/modules/products/types";

export type Visit = ProductCardData & { visitedAt: string };
