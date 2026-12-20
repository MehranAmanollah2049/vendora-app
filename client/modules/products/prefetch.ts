import type { Locale } from "~/i18n/routing";
import { prefetchList } from "~/lib/prefetch-list";

import { productKeys, productsPath } from "./keys";
import type { ProductList } from "./params";
import type { ProductCardData, ProductListMeta } from "./types";

export const prefetchProducts = (list: ProductList, locale: Locale) =>
  prefetchList<ProductCardData, ProductListMeta>(
    productKeys.list(locale, list),
    productsPath(list, null),
    locale,
  );
