"use client";

import { useEffect, useRef } from "react";

/**
 * Interval polling that:
 *  - pauses while the tab is hidden (visibilitychange),
 *  - never overlaps requests (in-flight guard),
 *  - cleans up on unmount / when `active` flips false,
 *  - always calls the latest callback without re-subscribing.
 */
export function usePolling(
  callback: () => void | Promise<void>,
  intervalMs: number,
  active = true,
) {
  const callbackRef = useRef(callback);
  const inFlight = useRef(false);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!active) return;

    const tick = () => {
      if (document.hidden || inFlight.current) return;
      inFlight.current = true;
      Promise.resolve()
        .then(() => callbackRef.current())
        .catch(() => {
          // Polling errors are surfaced by the caller's own state; a
          // failed tick must not kill the interval.
        })
        .finally(() => {
          inFlight.current = false;
        });
    };

    const id = setInterval(tick, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, active]);
}
