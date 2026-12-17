import { ArrowLeft } from 'lucide-react';

export default function GallerySkeleton({ title }: { title: string }) {
  return (
    <div className="relative w-full min-h-screen bg-[#051C30] overflow-hidden">
      {/* Header bar matching GalleryPage */}
      <div className="w-full bg-[#0F314D] relative z-40 pt-[120px] pb-8 md:pt-[140px] md:pb-10 px-10 md:px-20">
        <div className="relative flex items-center justify-center w-full">
          <span
            className="absolute left-0 md:left-0 text-[#48ABBF]/60 z-50"
            aria-hidden="true"
          >
            <ArrowLeft size={48} className="md:w-10 md:h-10" />
          </span>
          <h1 className="font-sans font-bold tracking-tight text-[#48ABBF] text-center text-[24px] sm:text-[28px] md:text-[38px] lg:text-[52px] leading-tight">
            {title}
          </h1>
        </div>
      </div>

      {/* Skeleton cards matching GroupCard grid */}
      <div className="w-full max-w-[1920px] mx-auto px-6 md:px-12 lg:px-16 py-12 md:py-16 grid grid-cols-1 md:grid-cols-2 gap-10 md:gap-12 lg:gap-14">
        {[0, 1].map((i) => (
          <div key={i} className="flex flex-col animate-pulse">
            <div className="aspect-[16/10] w-full rounded-xl bg-white/5 border border-white/10" />
            <div className="mt-6 md:mt-7 px-1 flex flex-col gap-3">
              <div className="h-8 w-2/3 rounded-md bg-white/10" />
              <div className="h-5 w-1/2 rounded-md bg-white/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

