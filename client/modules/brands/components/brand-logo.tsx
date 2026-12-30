import Image from "next/image";

import { storeInitials } from "~/modules/stores/store-initials";

/** A brand's logo tile, 1.6 times as wide as tall (PRD §12.13): its one-color
 * logo fitted on white inside a hairline frame, its initials on grey without
 * one. */
export function BrandLogo({
  brand,
  size,
}: {
  brand: { name: string; logo: string | null };
  /** Its height. */
  size: number;
}) {
  const style = {
    width: size * 1.6,
    height: size,
    borderRadius: size * 0.28,
  };
  if (!brand.logo) {
    return (
      <span
        aria-hidden
        style={{ ...style, fontSize: size * 0.34 }}
        className="font-display bg-grouped text-ink-hover grid shrink-0 place-items-center font-bold"
      >
        {storeInitials(brand.name)}
      </span>
    );
  }
  return (
    <Image
      src={brand.logo}
      alt=""
      // Sharp on 3x phone screens.
      width={size * 5}
      height={size * 3}
      draggable={false}
      style={{ ...style, padding: `${size * 0.12}px ${size * 0.16}px` }}
      className="border-border shrink-0 border bg-white object-contain"
    />
  );
}
