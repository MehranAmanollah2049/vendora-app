import Image from "next/image";

import { LogoMark } from "~/components/logo";

import { storeInitials } from "../store-initials";
import type { StoreCardData } from "../types";

/** A store's logo tile (PRD §12.10): without one its initials on grey, never a
 * random color. */
export function StoreLogo({
  store,
  size,
}: {
  store: Pick<StoreCardData, "name" | "logo" | "isPlatform">;
  size: number;
}) {
  // As round and as big as on the card, at any size.
  const radius = size * 0.28;
  if (store.logo) {
    return (
      <Image
        src={store.logo}
        alt=""
        // Three times its size: sharp on 3x phone screens (owner, 2026-12-29).
        width={size * 3}
        height={size * 3}
        draggable={false}
        style={{ width: size, height: size, borderRadius: radius }}
        className="shrink-0 object-cover"
      />
    );
  }
  if (store.isPlatform) return <LogoMark size={size} />;
  return (
    <span
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        fontSize: size * 0.34,
      }}
      className="font-display bg-grouped text-ink-hover grid shrink-0 place-items-center font-bold"
    >
      {storeInitials(store.name)}
    </span>
  );
}
