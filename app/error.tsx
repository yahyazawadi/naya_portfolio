'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Route error:', error);
    const isChunkError =
      error?.name === 'ChunkLoadError' ||
      error?.message?.includes('Loading chunk') ||
      error?.message?.includes('Failed to fetch dynamically imported module');

    if (isChunkError && typeof window !== 'undefined') {
      const key = 'naya_chunk_reload_attempted';
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1');
        window.location.reload();
      }
    }
  }, [error]);

  return (
    <div className="min-h-screen w-full bg-[#051C30] text-white flex flex-col items-center justify-center px-6 text-center gap-6">
      <h1 className="text-3xl md:text-4xl font-bold text-[#48ABBF] tracking-tight">
        Something went wrong
      </h1>
      <p className="text-white/75 max-w-md text-base">
        An unexpected error occurred while loading this page.
      </p>
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => reset()}
          className="px-6 py-2.5 rounded-full bg-[#48ABBF] text-[#051C30] font-bold hover:brightness-110 transition-all"
        >
          Try again
        </button>
        <Link
          href="/"
          className="px-6 py-2.5 rounded-full border border-white/20 text-white hover:bg-white/10 transition-all"
        >
          Go Home
        </Link>
      </div>
    </div>
  );
}

