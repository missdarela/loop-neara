/**
 * The full FYND logo — the shopping bag symbol alongside the lowercase
 * `fynd.` wordmark. Uses the approved dark artwork on dark surfaces;
 * light surfaces fall back to symbol + typeset wordmark until a light
 * / transparent artwork export is supplied.
 */

import { FyndSymbol } from "./FyndSymbol";

export function FyndLogo({
  height = 28,
  className = "",
}: {
  height?: number;
  className?: string;
}) {
  return (
    <>
      <span className={`fynd-art-dark ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/brand/fynd-logo-dark.png"
          alt="fynd."
          width={height * 3}
          height={height}
          style={{ width: height * 3, height }}
          className="block"
          draggable={false}
        />
      </span>
      <span
        className={`fynd-art-light items-center gap-1.5 ${className}`}
        style={{ height }}
        aria-hidden="true"
      >
        <FyndSymbol size={height} />
        <span
          className="font-bold leading-none text-foreground"
          style={{ fontSize: Math.round(height * 0.58) }}
        >
          fynd<span className="text-accent">.</span>
        </span>
      </span>
    </>
  );
}
