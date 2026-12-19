"use client";

import { useMediaQuery } from "~/hooks/use-media-query";

import { DesktopCategories } from "./desktop-categories";
import { PhoneCategories } from "./phone-categories";

/** `/categories` (PRD §12.14). Both layouts until the screen is known. */
export function CategoriesView() {
  const wide = useMediaQuery("(min-width: 768px)");
  return (
    <>
      {wide !== true && <PhoneCategories />}
      {wide !== false && <DesktopCategories />}
    </>
  );
}
