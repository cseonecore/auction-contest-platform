"use client";

import { useEffect } from "react";

/**
 * Single, delegated pointer listener that powers the cursor-follow
 * spotlight on any element marked with `data-spotlight`.
 *
 * Runs one rAF-throttled handler for the whole page instead of one
 * listener per card, and writes CSS variables directly to avoid
 * React re-renders on pointer move.
 */
export const InteractionLayer = () => {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    let lastEvent: PointerEvent | null = null;

    const update = () => {
      frame = 0;
      if (!lastEvent) return;

      const element = lastEvent.target as Element | null;
      const card = element?.closest?.("[data-spotlight]");
      if (!(card instanceof HTMLElement)) return;

      const rect = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${lastEvent.clientX - rect.left}px`);
      card.style.setProperty("--my", `${lastEvent.clientY - rect.top}px`);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      lastEvent = event;
      if (!frame) frame = requestAnimationFrame(update);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return null;
};
