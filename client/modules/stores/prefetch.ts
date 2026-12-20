import type { Locale } from "~/i18n/routing";
import { prefetchList } from "~/lib/prefetch-list";

import { storeKeys, storesPath } from "./keys";
import type { StoreList } from "./params";
import type { StoreCardData, StoreListMeta } from "./types";

export const prefetchStores = (list: StoreList, locale: Locale) =>
  prefetchList<StoreCardData, StoreListMeta>(
    storeKeys.list(locale, list),
    storesPath(list, null),
    locale,
  );
