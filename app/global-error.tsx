'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen w-full bg-[#051C30] text-white flex flex-col items-center justify-center px-6 text-center gap-6 font-sans">
        <h1 className="text-3xl font-bold text-[#48ABBF]">Something went wrong</h1>
        <button
          type="button"
          onClick={() => reset()}
          className="px-6 py-2.5 rounded-full bg-[#48ABBF] text-[#051C30] font-bold hover:brightness-110 transition-all"
        >
          Reload
        </button>
      </body>
    </html>
  );
}

