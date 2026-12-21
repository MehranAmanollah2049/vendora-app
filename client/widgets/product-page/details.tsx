"use client";

import { RichText } from "~/components/rich-text";
import { useT } from "~/i18n/use-t";
import { cn } from "~/lib/utils";
import type { ProductDetail } from "~/modules/products/types";

import { Clamp } from "./clamp";
import { SpecValue } from "./key-features";
import { ABOUT_ID, SECTION, SECTION_TITLE, SPECS_ID } from "./parts";

/** Phones: six lines and the gap under the first paragraph, so it ends
 * between two lines; then "Read more". */
const LINES = 143;
const ROWS = 236;

export function Description({ text }: { text: string }) {
  const t = useT("product");
  return (
    <section
      id={ABOUT_ID}
      className={cn(SECTION, "order-4 md:order-none md:gap-3")}
    >
      <h2 className={SECTION_TITLE}>{t("description")}</h2>
      <Clamp
        height={LINES}
        more={t("readMore")}
        layout={(content, button) => (
          <>
            {content}
            {button}
          </>
        )}
      >
        <div className="text-badge-text md:text-muted-foreground flex flex-col gap-2 text-sm leading-[1.6] md:gap-3 md:text-[15px] md:leading-[1.7]">
          <RichText text={text} />
        </div>
      </Clamp>
    </section>
  );
}

/** Every spec in one table, under its group (PRD §12.4). */
export function Specifications({
  groups,
}: {
  groups: ProductDetail["specGroups"];
}) {
  const t = useT("product");
  return (
    <section id={SPECS_ID} className={cn(SECTION, "order-2 md:order-none")}>
      <Clamp
        height={ROWS}
        more={t("seeAll")}
        layout={(content, button) => (
          <>
            <div className="flex items-center justify-between gap-3">
              <h2 className={SECTION_TITLE}>{t("specs")}</h2>
              {button}
            </div>
            {content}
          </>
        )}
      >
        <table className="border-border w-full table-fixed border-separate border-spacing-0 overflow-hidden rounded-xl border text-[13px] leading-[1.45] md:text-sm">
          <colgroup>
            <col className="w-2/5 md:w-60" />
            <col />
          </colgroup>
          {groups.map(({ name, specs }) => (
            <tbody key={name} className="group/specs">
              <tr>
                <th
                  colSpan={2}
                  scope="colgroup"
                  className="bg-muted border-border px-3 py-[9px] text-start text-[13px] font-semibold group-not-first-of-type/specs:border-t md:px-4 md:py-2.5"
                >
                  {name}
                </th>
              </tr>
              {specs.map((spec) => (
                <tr
                  key={spec.key}
                  className="hover:bg-muted/50 *:border-border transition-colors duration-200 *:px-3 *:py-2.5 *:text-start *:align-top *:wrap-break-word not-nth-2:*:border-t md:*:px-4 md:*:py-3"
                >
                  <th scope="row" className="text-muted-foreground font-medium">
                    {spec.name}
                  </th>
                  <td>
                    <SpecValue spec={spec} />
                  </td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </Clamp>
    </section>
  );
}
