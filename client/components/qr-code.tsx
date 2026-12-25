import { encode } from "uqr";

import { LogoMark } from "~/components/logo";
import { cn } from "~/lib/utils";

/** Dot radius in modules: big enough for every scanner to read. */
const DOT = 0.42;

/**
 * A QR code drawn as round ink dots on white, with round eye markers and
 * the Vendora mark in a cleared middle (owner, 2026-12-25). Error correction
 * `Q` (25%) keeps it readable with the mark on top.
 */
export function QrCode({
  value,
  size = 148,
  label,
  className,
}: {
  value: string;
  size?: number;
  label: string;
  className?: string;
}) {
  const { data, size: n } = encode(value, { ecc: "Q", border: 0 });
  const eyes: [number, number][] = [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ];
  const inEye = (r: number, c: number) =>
    eyes.some(([er, ec]) => r >= er && r < er + 7 && c >= ec && c < ec + 7);
  // The middle square the mark covers, an odd number of modules wide.
  const hole = Math.round(n * 0.22) | 1;
  const from = (n - hole) / 2;
  const inHole = (r: number, c: number) =>
    r >= from - 0.5 && r < from + hole && c >= from - 0.5 && c < from + hole;

  const dots: [number, number][] = [];
  data.forEach((row, r) =>
    row.forEach((on, c) => {
      if (on && !inEye(r, c) && !inHole(r, c)) dots.push([r, c]);
    }),
  );

  return (
    <div
      role="img"
      aria-label={label}
      className={cn("relative shrink-0", className)}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox={`-2.5 -2.5 ${n + 5} ${n + 5}`}
        width={size}
        height={size}
        aria-hidden
        className="block"
      >
        <rect
          x={-2.5}
          y={-2.5}
          width={n + 5}
          height={n + 5}
          rx={4}
          className="fill-background"
        />
        <g className="fill-primary">
          {dots.map(([r, c]) => (
            <circle key={`${r}-${c}`} cx={c + 0.5} cy={r + 0.5} r={DOT} />
          ))}
          {eyes.map(([r, c]) => (
            <g key={`${r}-${c}`}>
              <circle
                cx={c + 3.5}
                cy={r + 3.5}
                r={3}
                fill="none"
                className="stroke-primary"
                strokeWidth={1}
              />
              <circle cx={c + 3.5} cy={r + 3.5} r={1.5} />
            </g>
          ))}
        </g>
      </svg>
      <LogoMark
        size={Math.round((size * hole) / (n + 5)) - 4}
        className="absolute inset-0 m-auto"
      />
    </div>
  );
}
