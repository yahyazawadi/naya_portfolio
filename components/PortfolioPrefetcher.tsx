"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * PortfolioPrefetcher
 *
 * Silently prefetches category routes and off-screen static assets
 * during browser idle time so navigation feels instant without
 * competing with initial page load or user interactions.
 */
export default function PortfolioPrefetcher() {
  const router = useRouter();

  useEffect(() => {
    if (typeof window === "undefined" || (window as any)._staticPrefetched) {
      return;
    }

    let isCancelled = false;

    const runWhenIdle = (cb: () => void) => {
      if ("requestIdleCallback" in window) {
        (window as any).requestIdleCallback(cb, { timeout: 3000 });
      } else {
        setTimeout(cb, 2500);
      }
    };

    const prefetch = async () => {
      if (document.readyState !== "complete") {
        await new Promise((resolve) => window.addEventListener("load", resolve, { once: true }));
      }
      if (isCancelled) return;

      runWhenIdle(async () => {
        if (isCancelled) return;
        (window as any)._staticPrefetched = true;

        // Prefetch category route payloads in production so navbar/card clicks are instant
        if (process.env.NODE_ENV === "production") {
          const routes = ["/digital-art", "/traditional-art", "/graphic-design", "/animation"];
          for (const route of routes) {
            if (isCancelled) return;
            router.prefetch(route);
          }
        }

        // Prefetch secondary page vectors gently in chunks of 2
        const secondaryAssets = [
          "/vectors/page_left_side.webp",
          "/vectors/page_right_side.webp",
          "/vectors/bottompagecirclesandnaya.webp",
        ];

        for (let i = 0; i < secondaryAssets.length; i += 2) {
          if (isCancelled) break;
          const chunk = secondaryAssets.slice(i, i + 2);
          await Promise.all(
            chunk.map(
              (url) =>
                new Promise((resolve) => {
                  const img = new Image();
                  img.decoding = "async";
                  img.onload = resolve;
                  img.onerror = resolve;
                  img.src = url;
                })
            )
          );
        }
      });
    };

    prefetch();

    return () => {
      isCancelled = true;
    };
  }, [router]);

  return null;
}
