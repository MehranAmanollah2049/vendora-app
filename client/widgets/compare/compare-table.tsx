"use client";

import { Cancel01Icon, PlusSignIcon } from "@hugeicons/core-free-icons";

import { Collapse } from "~/components/collapse";
import { Glide } from "~/components/glide";
import { Link } from "~/i18n/navigation";
import { useT } from "~/i18n/use-t";
import { AddToCart } from "~/modules/cart/components/add-to-cart";
import type { ComparedProduct } from "~/modules/products/types";
import { Icon } from "~/ui/icon";
import { Ripple } from "~/ui/ripple";

import {
  BestTag,
  offerOf,
  Photo,
  Price,
  Score,
  Slide,
  useSameText,
  Value,
  type CompareGroup,
} from "./parts";

/** Desktop: one framed table whose column lines never break (PRD §12.12, board
 * `Compare`). */
export function CompareTable({
  products,
  groups,
  onlyDifferences,
  category,
  onRemove,
  onAdd,
}: {
  products: ComparedProduct[];
  groups: CompareGroup[];
  onlyDifferences: boolean;
  category: { slug: string; name: string };
  onRemove: (id: string) => void;
  /** Missing when there is no room. */
  onAdd?: () => void;
}) {
  const t = useT("compare");
  const sameText = useSameText();
  // Rows don't slide: their text would leave the lines.
  const columns = products.map((p) => p.id).join();
  const slot = onAdd && <td />;
  return (
    <Glide on={String(onlyDifferences)}>
      <table className="border-border [&_tr>*+*]:border-border w-full table-fixed border-separate border-spacing-0 rounded-2xl border text-sm [&_tr>*]:border-b [&_tr>*]:px-3 [&_tr>*]:text-start [&_tr>*]:align-top lg:[&_tr>*]:px-4 [&_tr>*+*]:border-s">
        <colgroup>
          <col className="w-36 lg:w-[200px]" />
        </colgroup>
        <thead>
          {/* Pinned from the names down: the photos scroll away, or they would
              cover half a laptop's screen. */}
          <tr className="*:bg-background *:border-border *:sticky *:top-[calc(var(--header)-148px)] *:z-10 *:py-4 *:first:rounded-ss-2xl *:last:rounded-se-2xl">
            <th
              scope="col"
              className="text-muted-foreground align-bottom! text-[13px] leading-[1.6] font-medium"
            >
              {t.rich("bestNote", {
                best: () => (
                  <span className="inline-flex align-middle">
                    <BestTag />
                  </span>
                ),
              })}
            </th>
            {products.map((product) => (
              <th key={product.id} scope="col" className="font-normal">
                <Slide on={columns} className="relative flex flex-col gap-2">
                  <Photo
                    product={product}
                    className="border-border h-[132px] shrink-0 rounded-xl border"
                  />
                  <button
                    type="button"
                    aria-label={t("remove", { title: product.title })}
                    onClick={() => onRemove(product.id)}
                    className="text-muted-foreground hover:bg-muted hover:text-foreground bg-background focus-visible:ring-ring absolute end-1.5 top-1.5 grid size-8 place-items-center rounded-lg shadow-[0_1px_2px_rgb(15_16_18/.08)] transition-colors duration-200 outline-none focus-visible:ring-2"
                  >
                    <Ripple />
                    <Icon icon={Cancel01Icon} size={16} />
                  </button>
                  <Link
                    href={`/p/${product.id}/${product.slug}`}
                    className="hover:text-link focus-visible:ring-ring line-clamp-2 min-h-10 rounded-sm leading-5 font-semibold transition-colors duration-200 outline-none focus-visible:ring-2"
                  >
                    {product.title}
                  </Link>
                  <Score
                    product={product}
                    className="text-muted-foreground text-[13px]"
                  />
                  {/* In narrow columns the old price goes under: its line is kept. */}
                  <div className="max-xl:min-h-11">
                    <Price
                      product={product}
                      className="text-lg max-xl:flex-col"
                    />
                  </div>
                  <AddToCart
                    offer={offerOf(product)}
                    name={product.title}
                    compact
                    className="h-10"
                    buttonClassName="px-2"
                  />
                </Slide>
              </th>
            ))}
            {onAdd && (
              <th scope="col" className="font-normal">
                <Link
                  href={`/categories/${category.slug}`}
                  onClick={onAdd}
                  className="border-rail text-muted-foreground hover:border-brand hover:text-link focus-visible:ring-ring absolute inset-x-3 inset-y-4 flex flex-col items-center justify-center gap-2.5 rounded-[14px] border-[1.5px] border-dashed p-2 text-center text-[13px] font-medium transition-colors duration-200 outline-none focus-visible:ring-2 lg:inset-x-4"
                >
                  <Ripple />
                  <span className="bg-muted grid size-11 place-items-center rounded-xl">
                    <Icon icon={PlusSignIcon} size={20} />
                  </span>
                  <span>{t("addProduct")}</span>
                  <small className="text-faint -mt-1.5 text-xs">
                    {category.name}
                  </small>
                </Link>
              </th>
            )}
          </tr>
        </thead>
        {groups.map(({ name, rows }) => {
          const same = sameText(rows);
          return (
            <tbody key={name} className="group/body">
              <tr className="group-last-of-type/body:last:*:border-b-0">
                <th
                  scope="rowgroup"
                  className="pt-[22px] pb-2.5 text-[15px] font-bold"
                >
                  <div>
                    {name}
                    <Collapse show={onlyDifferences && same !== null}>
                      <span className="text-faint block pt-1 text-xs leading-[1.45] font-normal">
                        {same}
                      </span>
                    </Collapse>
                  </div>
                </th>
                {products.map((product) => (
                  <td key={product.id} />
                ))}
                {slot}
              </tr>
              {rows
                .filter((row) => !onlyDifferences || !row.same)
                .map((row) => (
                  <tr
                    key={row.key}
                    className="*:border-b-muted! *:py-3 group-last-of-type/body:last:*:border-b-0"
                  >
                    <th
                      scope="row"
                      className="text-muted-foreground font-medium"
                    >
                      {row.name}
                    </th>
                    {products.map((product, i) => (
                      <td key={product.id}>
                        <Slide
                          on={columns}
                          className="flex flex-wrap items-center gap-x-2 gap-y-1 wrap-anywhere"
                        >
                          <span>
                            <Value spec={row.specs[i]!} />
                          </span>
                          {row.best[i] && <BestTag />}
                        </Slide>
                      </td>
                    ))}
                    {slot}
                  </tr>
                ))}
            </tbody>
          );
        })}
      </table>
    </Glide>
  );
}
