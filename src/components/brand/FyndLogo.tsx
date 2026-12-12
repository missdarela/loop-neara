/**
 * The full FYND logo — the shopping bag symbol alongside the lowercase
 * `fynd.` wordmark. Dark surfaces use the approved dark artwork; light
 * surfaces use the transparent-background orange artwork. Both exports
 * share a 3:1 aspect ratio.
 */

export function FyndLogo({
  height = 32,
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
      <span className={`fynd-art-light ${className}`} style={{ height }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/brand/fynd-logo-light.png"
          alt="fynd."
          width={height * 3}
          height={height}
          style={{ width: height * 3, height }}
          className="block"
          draggable={false}
        />
      </span>
    </>
  );
}
