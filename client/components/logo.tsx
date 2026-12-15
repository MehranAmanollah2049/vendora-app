import { cn } from "~/lib/utils";

/**
 * The Vendora mark (board `Brand`, PRD §14.1): a red rounded square with a
 * white "V" that opens like a shopping bag and a dot like a price-tag hole.
 * `inverted` is the white tile with a red mark (on red surfaces). The one
 * drawn SVG in the app besides the sign-in brand logos.
 */
export function LogoMark({
  size = 36,
  inverted = false,
  className,
}: {
  size?: number;
  inverted?: boolean;
  className?: string;
}) {
  const tile = inverted ? "var(--color-background)" : "var(--color-brand)";
  const mark = inverted ? "var(--color-brand)" : "var(--color-background)";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      aria-hidden
      className={cn("shrink-0", className)}
    >
      <rect width="36" height="36" rx="11" fill={tile} />
      <path
        d="M10 13l8 11.5L26 13"
        fill="none"
        stroke={mark}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="8.8" r="2" fill={mark} />
    </svg>
  );
}

/** Mark + lowercase wordmark. The wordmark is Geist 700 in every locale
 * (PRD §14.1), so it never switches to the RTL font. */
export function Logo({
  size = 32,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn("text-foreground inline-flex items-center", className)}
      style={{ gap: size * 0.3 }}
    >
      <LogoMark size={size} />
      <span
        dir="ltr"
        className="font-[family-name:var(--font-geist)] leading-none font-bold tracking-[-0.05em]"
        style={{ fontSize: size * 0.8 }}
      >
        vendora
      </span>
    </span>
  );
}
