/**
 * The lowercase `fynd.` wordmark. Uses the approved dark artwork on dark
 * surfaces; light surfaces fall back to the typeset wordmark until a
 * light-background / transparent artwork export is supplied.
 */

export function FyndWordmark({
  height = 16,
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
          src="/assets/brand/fynd-wordmark-dark.png"
          alt="fynd."
          width={height * 3}
          height={height}
          style={{ width: height * 3, height }}
          className="block"
          draggable={false}
        />
      </span>
      <span
        className={`fynd-art-light font-bold leading-none text-foreground ${className}`}
        style={{ fontSize: Math.round(height * 1.05) }}
        aria-hidden="true"
      >
        fynd<span className="text-accent">.</span>
      </span>
    </>
  );
}
