"use client";

/**
 * Shared IntersectionObserver visibility hook. Returns a ref to attach
 * to the observed element plus a boolean that is true while the element
 * intersects the viewport at the given threshold. `disabled` suppresses
 * observation (and reports not-visible) without unmounting.
 */

import { useEffect, useRef, useState } from "react";

export function useVisibleMedia<T extends Element = HTMLElement>(options?: {
  threshold?: number;
  rootMargin?: string;
  disabled?: boolean;
}) {
  const threshold = options?.threshold ?? 0.6;
  const rootMargin = options?.rootMargin ?? "0px";
  const disabled = options?.disabled ?? false;
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (disabled || !el || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold, rootMargin },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold, rootMargin, disabled]);

  return [ref, disabled ? false : visible] as const;
}
