/**
 * Seasonal promotional illustration — the festive shopping basket.
 * Reserved for the Christmas Market experience; must not appear in the
 * permanent app identity (header, dashboard, studio, auth screens).
 *
 * Dependency: a Christmas Market page does not exist yet — this
 * component is prepared for it but is not mounted anywhere.
 */

export function ChristmasBasket({
  className = "",
  priority = false,
}: {
  className?: string;
  priority?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/christmas-basket.png"
      alt="A festive basket filled with wrapped Christmas gifts"
      width={1254}
      height={1254}
      loading={priority ? "eager" : "lazy"}
      className={`h-auto w-full rounded-xl object-contain ${className}`}
      draggable={false}
    />
  );
}
