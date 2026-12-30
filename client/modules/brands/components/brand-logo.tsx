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

/** A brand's name in its page's top bar and breadcrumb: its logo on phones
 * (the top bar), the name on desktop (owner, 2026-12-30). */
export function BrandCrumb({
  brand,
}: {
  brand: { name: string; logo: string | null };
}) {
  if (!brand.logo) return brand.name;
  return (
    <>
      <Image
        src={brand.logo}
        alt={brand.name}
        // w-auto: the loaded file sets its width.
        width={240}
        height={120}
        draggable={false}
        // Every file is one band tall, so a near-square mark (Apple) fills it
        // where a wordmark doesn't: the narrower the file, the shorter it's
        // drawn, wordmarks (2:1 and wider) 44px in the 56px bar.
        onLoad={({ currentTarget: img }) => {
          const ratio = img.naturalWidth / img.naturalHeight;
          img.style.height = `${44 * Math.min(1, (ratio / 2) ** 0.35)}px`;
          img.style.visibility = "visible";
        }}
        className="invisible block h-11 w-auto md:hidden"
      />
      <span className="max-md:hidden">{brand.name}</span>
    </>
  );
}
