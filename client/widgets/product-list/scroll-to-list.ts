import { scrollToTop } from "~/lib/scroll-to-top";

/** On a list with something above it, the brand page's header. */
export const LIST_ID = "product-list";

/** To the start of the list: the page's top, unless the list has an id. */
export const scrollToList = () => scrollToTop(document.getElementById(LIST_ID));
