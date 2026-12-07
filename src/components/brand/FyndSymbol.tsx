/**
 * The standalone FYND symbol — the shopping bag incorporating the
 * location-pin/F motif. Rendered on a Near Black chip so the artwork's
 * own dark background reads as an intentional badge on light surfaces
 * and disappears into dark surfaces.
 */

const NEAR_BLACK = "#0B0B0B";

export function FyndSymbol({
  size = 28,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[22%] ${className}`}
      style={{ width: size, height: size, backgroundColor: NEAR_BLACK }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/assets/brand/fynd-symbol-dark.png"
        alt="FYND symbol"
        width={size}
        height={size}
        className="block h-full w-full object-contain"
        draggable={false}
      />
    </span>
  );
}
