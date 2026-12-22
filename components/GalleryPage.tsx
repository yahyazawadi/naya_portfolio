'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight, ArrowLeft, Play, Download } from 'lucide-react';
import { useSearchParams, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import Footer from './Footer';
import SmartImage, { getCachedIsAdmin } from './SmartImage';
import { getPortfolioGroupImages } from '../app/actions/portfolio';

const CustomVideoPlayer = dynamic(() => import('./CustomVideoPlayer'), {
  ssr: false,
});

// ─── Types ────────────────────────────────────────────────────────────────────
export interface GalleryItem {
  url: string;
  description?: string;
  date?: string;
  thumbnailUrl?: string;
}

export interface ArtGroup {
  id: string;
  title: string;
  description: string;
  date?: string;
  coverImage: string;
  coverThumbnailUrl?: string;
  imageCount?: number;
  images: GalleryItem[];
}

interface GalleryPageProps {
  title: string;
  groups: ArtGroup[];
}

// ─── Utility ──────────────────────────────────────────────────────────────────
const isVideo = (src: string) => {
  const videoExtensions = ['.mp4', '.webm', '.ogg', '.mov'];
  return videoExtensions.some(ext => src.toLowerCase().split('?')[0].endsWith(ext));
};

const cleanVideoUrl = (src: string) => {
  if (src && src.includes('?poster=')) {
    return src.split('?poster=')[0];
  }
  return src;
};

const extractPosterUrl = (src: string) => {
  if (src && src.includes('?poster=')) {
    try {
      return decodeURIComponent(src.split('?poster=')[1].split('&')[0]);
    } catch {}
  }
  return undefined;
};

function AssetWithFade({ 
  src, 
  alt, 
  className, 
  onConverted, 
  onEnded, 
  isPlaying, 
  loop = false,
  poster,
  onDimensions,
  eager = false,
}: { 
  src: string, 
  alt: string, 
  className?: string, 
  onConverted?: (newUrl: string) => void, 
  onEnded?: () => void, 
  isPlaying?: boolean, 
  loop?: boolean,
  poster?: string,
  onDimensions?: (ratio: number) => void,
  eager?: boolean,
}) {
  const [isLoaded, setIsLoaded] = useState(false);
  const video = isVideo(src);

  const posterUrl = poster || extractPosterUrl(src);

  const isLightbox = className?.includes('lightbox-image');

  return (
    <div className={`relative w-full h-full flex items-center justify-center rounded-sm overflow-hidden ${isLightbox ? 'bg-transparent' : 'bg-white/5'}`}>
      {video ? (
        isLightbox ? (
          <CustomVideoPlayer
            key={cleanVideoUrl(src)}
            src={cleanVideoUrl(src)}
            poster={posterUrl}
            autoPlay={true}
            loop={loop}
            muted={false}
            playsInline
            className="w-full h-full max-w-full max-h-full"
            onEnded={onEnded}
            onLoadedData={() => setIsLoaded(true)}
            objectFit="contain"
          />
        ) : (
          <div className="relative w-full h-full">
            {posterUrl ? (
              <>
                <img
                  src={posterUrl}
                  alt={alt}
                  loading={eager ? 'eager' : 'lazy'}
                  decoding="async"
                  fetchPriority={eager ? 'high' : 'auto'}
                  onLoad={(e) => {
                    setIsLoaded(true);
                    if (onDimensions && e.currentTarget.naturalWidth && e.currentTarget.naturalHeight) {
                      onDimensions(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight);
                    }
                  }}
                  className={`protected-media ${className} w-full h-full object-cover`}
                />
                <div className="media-shield" aria-hidden="true" />
              </>
            ) : (
              <video
                src={`${cleanVideoUrl(src)}#t=0.1`}
                preload="metadata"
                muted
                playsInline
                onLoadedData={() => setIsLoaded(true)}
                onLoadedMetadata={(e) => {
                  setIsLoaded(true);
                  if (onDimensions && e.currentTarget.videoWidth && e.currentTarget.videoHeight) {
                    onDimensions(e.currentTarget.videoWidth / e.currentTarget.videoHeight);
                  }
                }}
                className={`${className} w-full h-full object-cover pointer-events-none`}
              />
            )}
            <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover/tile:bg-black/35 transition-colors pointer-events-none">
              <div className="w-12 h-12 md:w-14 md:h-14 rounded-full bg-black/65 border border-white/25 backdrop-blur-md flex items-center justify-center text-white shadow-xl group-hover/tile:scale-110 transition-transform">
                <Play size={22} className="ml-0.5 fill-white" />
              </div>
            </div>
          </div>
        )
      ) : (
        <SmartImage
          src={src}
          alt={alt}
          loading={eager || isLightbox ? 'eager' : 'lazy'}
          fetchPriority={eager || isLightbox ? 'high' : 'auto'}
          onLoad={(e: any) => {
            setIsLoaded(true);
            const target = e?.currentTarget;
            if (onDimensions && target?.naturalWidth && target?.naturalHeight) {
              onDimensions(target.naturalWidth / target.naturalHeight);
            }
          }}
          className={`${className} transition-opacity duration-150 ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
          onConverted={onConverted}
        />
      )}
      {!isLoaded && (
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full animate-[shimmer_2s_infinite] pointer-events-none" />
      )}
    </div>
  );
}

// ─── GroupCard ─────────────────────────────────────────────────────────────────
function GroupCard({
  group,
  onSelect,
  onPrefetch,
  onConverted,
  eager = false,
}: {
  group: ArtGroup;
  onSelect: () => void;
  onPrefetch?: () => void;
  onConverted: (oldUrl: string, newUrl: string) => void;
  eager?: boolean;
}) {
  const cleanTitle = group.title.replace(/:+$/, '');
  const coverSrc = !isVideo(group.coverImage) && group.coverThumbnailUrl
    ? group.coverThumbnailUrl
    : group.coverImage;
  const workCount = group.imageCount ?? group.images.length;

  return (
    <div
      onClick={onSelect}
      onMouseEnter={onPrefetch}
      className="group/card cursor-pointer flex flex-col"
    >
      {/* Standalone Image */}
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-white/10 group-hover/card:border-[#48ABBF]/50 shadow-2xl bg-black/20 transition-all duration-300 group-hover/card:scale-[1.015]">
        <AssetWithFade 
          src={coverSrc} 
          alt={cleanTitle} 
          className="w-full h-full object-cover transition-transform duration-500" 
          onConverted={(newUrl) => onConverted(group.coverImage, newUrl)}
          poster={group.coverThumbnailUrl}
          eager={eager}
        />
        <div className="absolute inset-0 bg-black/0 group-hover/card:bg-black/30 transition-all duration-300 flex items-center justify-center">
          <span className="text-white text-sm md:text-base font-semibold opacity-0 group-hover/card:opacity-100 transition-opacity duration-300 bg-black/70 border border-white/20 px-6 py-2.5 rounded-full backdrop-blur-md tracking-wide">
            View Gallery →
          </span>
        </div>
        <div className="absolute bottom-3.5 left-3.5">
          <span className="text-[#051C30] text-xs font-extrabold uppercase tracking-wider bg-[#48ABBF] px-3 py-1 rounded-full shadow-md">
            {workCount} {workCount === 1 ? 'Work' : 'Works'}
          </span>
        </div>
      </div>

      {/* Standalone Text Below */}
      <div className="mt-4 md:mt-5 px-1 flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-sans font-bold tracking-tight text-[#48ABBF] group-hover/card:text-[#3FE2FF] transition-colors text-[20px] md:text-[22px] lg:text-[24px] leading-snug">
            {cleanTitle}
          </h2>
          {group.date && (
            <span className="text-white/40 text-[11px] md:text-xs font-bold tracking-widest uppercase whitespace-nowrap">
              {group.date}
            </span>
          )}
        </div>
        {group.description && group.description.trim().length > 1 && (
          <p className="text-white/75 text-[14px] md:text-[15px] leading-relaxed line-clamp-2">
            {group.description}
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Lightbox ──────────────────────────────────────────────────────────────────
function Lightbox({ 
  images, 
  currentIndex, 
  isAdmin,
  onClose, 
  onNext, 
  onPrev 
}: { 
  images: GalleryItem[]; 
  currentIndex: number; 
  isAdmin: boolean;
  onClose: () => void;
  onNext: () => void;
  onPrev: () => void;
}) {
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [mounted, setMounted] = useState(false);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const panStartRef = useRef({ x: 0, y: 0 });
  const currentItem = images[currentIndex];
  const currentIsVideo = isVideo(currentItem.url);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Reset zoom & pan when switching slides
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [currentIndex]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (currentIsVideo) {
      setTouchStart(null);
      return;
    }
    const target = e.target as HTMLElement | null;
    if (
      target?.closest?.('.cvp-player-container') ||
      target?.closest?.('.cvp-bottom-overlay') ||
      target?.closest?.('.cvp-popover-anchor') ||
      target?.closest?.('[data-no-lightbox-swipe]')
    ) {
      setTouchStart(null);
      return;
    }
    if (zoom > 1 && e.targetTouches.length === 1) {
      isDraggingRef.current = true;
      dragStartRef.current = { x: e.targetTouches[0].clientX, y: e.targetTouches[0].clientY };
      panStartRef.current = pan;
      return;
    }
    setTouchStart(e.targetTouches[0].clientX);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (zoom > 1 && isDraggingRef.current && e.targetTouches.length === 1) {
      const dx = e.targetTouches[0].clientX - dragStartRef.current.x;
      const dy = e.targetTouches[0].clientY - dragStartRef.current.y;
      setPan({ x: panStartRef.current.x + dx, y: panStartRef.current.y + dy });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (currentIsVideo) {
      setTouchStart(null);
      return;
    }
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      return;
    }
    if (zoom > 1 || touchStart === null) return;
    const touchEnd = e.changedTouches[0].clientX;
    const diff = touchStart - touchEnd;

    if (diff > 50) onNext(); // Swipe left
    if (diff < -50) onPrev(); // Swipe right
    setTouchStart(null);
  };

  const handleTouchCancel = () => {
    isDraggingRef.current = false;
    setTouchStart(null);
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (currentIsVideo) return;
    e.stopPropagation();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setZoom(prev => {
      const next = Math.min(3.5, Math.max(1, Number((prev + delta).toFixed(2))));
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoom <= 1 || currentIsVideo) return;
    e.preventDefault();
    isDraggingRef.current = true;
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    panStartRef.current = pan;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({ x: panStartRef.current.x + dx, y: panStartRef.current.y + dy });
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  const toggleDoubleZoom = (e: React.MouseEvent) => {
    if (currentIsVideo) return;
    e.stopPropagation();
    setZoom(prev => {
      if (prev > 1) {
        setPan({ x: 0, y: 0 });
        return 1;
      }
      return 2;
    });
  };

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const rawUrl = cleanVideoUrl(currentItem.url);
    const fileName = rawUrl.split('/').pop()?.split('?')[0] || `naya-artwork-${currentIndex + 1}`;
    try {
      const fetchUrl = rawUrl.startsWith('http')
        ? `/api/proxy?url=${encodeURIComponent(rawUrl)}`
        : rawUrl;
      const res = await fetch(fetchUrl);
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(rawUrl, '_blank', 'noopener,noreferrer');
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onNext();
      if (e.key === 'ArrowLeft') onPrev();
    };
    window.addEventListener('keydown', handleKeyDown);
    
    // Lock scroll on both body and html
    const originalBodyOverflow = document.body.style.overflow;
    const originalHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalBodyOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
    };
  }, [onClose, onNext, onPrev]);

  if (!mounted) return null;

  return createPortal(
    <div 
      className={`fixed inset-0 z-[99999] flex items-center justify-center touch-none select-none ${currentIsVideo ? 'bg-black' : 'bg-black/95 animate-fadeIn'}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      onClick={onClose}
    >
      <button 
        className={`fixed top-5 right-5 md:top-8 md:right-8 text-white bg-black/80 hover:bg-black/95 border border-white/20 rounded-full z-[220] p-2.5 transition-colors shadow-2xl ${currentIsVideo ? '' : 'backdrop-blur-md'}`}
        onClick={(e) => { e.stopPropagation(); onClose(); }}
        aria-label="Close"
      >
        <X size={28} />
      </button>

      {/* Navigation Buttons — vertically centered on edges so they never collide with video player controls */}
      <button 
        className={`fixed left-4 md:left-8 top-1/2 -translate-y-1/2 w-12 h-12 md:w-14 md:h-14 flex items-center justify-center bg-black/75 hover:bg-[#48ABBF] hover:text-[#051C30] border border-white/15 rounded-full text-white transition-colors z-[210] shadow-xl ${currentIsVideo ? '' : 'backdrop-blur-md'}`}
        onClick={(e) => { e.stopPropagation(); onPrev(); }}
        aria-label="Previous"
      >
        <ChevronLeft size={26} className="md:w-7 md:h-7 -translate-x-0.5" />
      </button>
      <button 
        className={`fixed right-4 md:right-8 top-1/2 -translate-y-1/2 w-12 h-12 md:w-14 md:h-14 flex items-center justify-center bg-black/75 hover:bg-[#48ABBF] hover:text-[#051C30] border border-white/15 rounded-full text-white transition-colors z-[210] shadow-xl ${currentIsVideo ? '' : 'backdrop-blur-md'}`}
        onClick={(e) => { e.stopPropagation(); onNext(); }}
        aria-label="Next"
      >
        <ChevronRight size={26} className="md:w-7 md:h-7 translate-x-0.5" />
      </button>

      <div 
        className="relative w-full h-full flex items-center justify-center p-0" 
        onClick={(e) => e.stopPropagation()}
      >
        {/* Main Video / Image container — fills 100% of viewport */}
        <div className="w-screen h-screen flex items-center justify-center">
          <AssetWithFade 
            src={currentItem.url} 
            alt={currentItem.description || `Artwork ${currentIndex + 1}`} 
            className="lightbox-image w-full h-full object-contain pointer-events-auto"
            isPlaying={true}
            loop={true}
            poster={currentItem.thumbnailUrl}
          />
        </div>

        {/* Floating Info & Page Indicator */}
        <div className="fixed top-5 left-5 right-20 md:top-8 md:left-8 md:right-24 flex items-center gap-3 pointer-events-none z-[150]">
          {/* Description & Date Badge */}
          {(currentItem.description || currentItem.date) && (
            <div className={`bg-black/80 px-5 py-2 rounded-full border border-white/15 max-w-[60vw] text-left pointer-events-auto flex items-center gap-3 shadow-2xl ${currentIsVideo ? '' : 'backdrop-blur-xl animate-fadeIn'}`}>
              {currentItem.date && (
                <span className="text-[#48ABBF] text-[12px] font-black uppercase tracking-[0.2em] whitespace-nowrap">
                  {currentItem.date}
                </span>
              )}
              {currentItem.description && (
                <p className="text-white text-sm md:text-base leading-snug font-bold truncate">
                  {currentItem.description}
                </p>
              )}
            </div>
          )}

          {/* Admin-Only Download Button */}
          {isAdmin && (
            <button
              type="button"
              onClick={handleDownload}
              className="ml-auto bg-black/70 hover:bg-[#48ABBF] hover:text-[#051C30] backdrop-blur-md p-2 rounded-full border border-white/15 text-white transition-all pointer-events-auto shrink-0"
              title="Download (Admin Only)"
              aria-label="Download"
            >
              <Download size={16} />
            </button>
          )}

          {/* Page Indicator */}
          <div className={`bg-black/70 backdrop-blur-md px-4 py-2 rounded-full border border-white/15 text-white/80 text-[11px] font-black tracking-[0.25em] uppercase pointer-events-auto shrink-0 ${!isAdmin ? 'ml-auto' : ''}`}>
            {currentIndex + 1} / {images.length}
          </div>
        </div>
      </div>
    </div>,
    document.documentElement
  );
}

// ─── GroupDetailView ───────────────────────────────────────────────────────────
const GALLERY_PAGE_SIZE = 12;

function GroupDetailView({
  group,
  onImageClick,
  onConverted,
}: {
  group: ArtGroup;
  onImageClick: (index: number) => void;
  onConverted: (oldUrl: string, newUrl: string) => void;
}) {
  const [ratios, setRatios] = useState<Record<number, number>>({});
  const [visibleCount, setVisibleCount] = useState(GALLERY_PAGE_SIZE);
  const [viewportMode, setViewportMode] = useState<'lg' | 'md' | 'sm'>('lg');
  const loadMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updateMode = () => {
      const w = window.innerWidth;
      if (w >= 1024) setViewportMode('lg');
      else if (w >= 768) setViewportMode('md');
      else setViewportMode('sm');
    };
    updateMode();
    window.addEventListener('resize', updateMode);
    return () => window.removeEventListener('resize', updateMode);
  }, []);

  useEffect(() => {
    setVisibleCount(GALLERY_PAGE_SIZE);
    setRatios({});
  }, [group.id]);

  useEffect(() => {
    if (visibleCount >= group.images.length) return;
    const el = loadMoreRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(group.images.length, prev + GALLERY_PAGE_SIZE));
        }
      },
      { rootMargin: '400px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visibleCount, group.images.length]);

  const visibleImages = group.images.slice(0, visibleCount);
  const hasMore = visibleCount < group.images.length;

  const handleDimensions = useCallback((idx: number, ratio: number) => {
    if (!Number.isFinite(ratio) || ratio <= 0) return;
    setRatios(prev => {
      if (prev[idx] && Math.abs(prev[idx] - ratio) < 0.01) return prev;
      return { ...prev, [idx]: ratio };
    });
  }, []);

  const buildRows = (targetRatio: number, maxPerRow: number) => {
    const built: { items: { item: GalleryItem; index: number; ratio: number }[]; sumRatio: number }[] = [];
    let currentRow: { item: GalleryItem; index: number; ratio: number }[] = [];
    let currentSum = 0;

    visibleImages.forEach((item, index) => {
      const ratio = ratios[index] || 1.5;
      if (currentRow.length > 0 && (currentRow.length >= maxPerRow || currentSum + ratio > targetRatio)) {
        built.push({ items: currentRow, sumRatio: currentSum });
        currentRow = [];
        currentSum = 0;
      }
      currentRow.push({ item, index, ratio });
      currentSum += ratio;
    });
    if (currentRow.length > 0) {
      built.push({ items: currentRow, sumRatio: currentSum });
    }
    return built;
  };

  const lgRows = viewportMode === 'lg' ? buildRows(3.7, 3) : [];
  const mdRows = viewportMode === 'md' ? buildRows(3.7, 2) : [];

  const renderJustifiedRows = (
    rowList: { items: { item: GalleryItem; index: number; ratio: number }[]; sumRatio: number }[],
    shortThreshold: number,
    scaleDivisor: number
  ) =>
    rowList.map((row, rowIdx) => {
      const isLastShortRow = rowIdx === rowList.length - 1 && row.sumRatio < shortThreshold;
      const rowMaxWidth = isLastShortRow ? `${Math.min(100, (row.sumRatio / scaleDivisor) * 100)}%` : '100%';
      return (
        <div
          key={rowIdx}
          className="flex gap-3 md:gap-4 items-stretch"
          style={{ maxWidth: rowMaxWidth }}
        >
          {row.items.map(({ item, index, ratio }) => (
            <div
              key={index}
              id={`gallery-item-${index}`}
              className={`group/tile ${isVideo(item.url) ? 'cursor-pointer' : 'cursor-zoom-in'} relative scroll-mt-24 flex flex-col min-w-0`}
              style={{ flex: ratio }}
              onClick={() => onImageClick(index)}
            >
              <div className="bg-white/5 border border-white/10 rounded-lg overflow-hidden hover:border-[#48ABBF]/50 transition-colors duration-300 shadow-xl flex flex-col h-full">
                <div className="w-full overflow-hidden" style={{ aspectRatio: String(ratio) }}>
                  <AssetWithFade 
                    src={!isVideo(item.url) && item.thumbnailUrl ? item.thumbnailUrl : item.url} 
                    alt={`${group.title} ${index + 1}`} 
                    className="w-full h-full object-contain group-hover/tile:scale-[1.02] duration-500 transition-transform" 
                    onConverted={(newUrl) => onConverted(item.url, newUrl)}
                    poster={item.thumbnailUrl}
                    onDimensions={(r) => handleDimensions(index, r)}
                    eager={index < 6}
                  />
                </div>
                {(item.date || item.description) && (
                  <div className="px-4 py-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1 bg-[#072038]/85 mt-auto">
                    {item.date && (
                      <span className="text-[#48ABBF] text-[11px] font-black uppercase tracking-[0.2em] whitespace-nowrap">
                        {item.date}
                      </span>
                    )}
                    {item.description && (
                      <p className="text-white/90 text-sm leading-snug font-semibold">
                        {item.description}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      );
    });

  return (
    <div className="w-full animate-fadeIn">
      {/* Wide Screens (Desktop >= 1024px): Justified Row Gallery (~3 per row, uncropped) */}
      {viewportMode === 'lg' && (
        <div className="hidden lg:flex lg:flex-col lg:gap-4 max-w-[2300px] mx-auto px-4 md:px-6 lg:px-8 py-8">
          {renderJustifiedRows(lgRows, 2.2, 2.8)}
        </div>
      )}

      {/* Medium / Half-Screen Windows (768px - 1023px): Justified Row Gallery (~2 per row, uncropped) */}
      {viewportMode === 'md' && (
        <div className="hidden md:flex md:flex-col md:gap-4 lg:hidden px-8 py-6">
          {renderJustifiedRows(mdRows, 1.3, 1.8)}
        </div>
      )}

      {/* Mobile Screens (< 768px): Clean Vertical Layout (uncropped, exact order) */}
      {viewportMode === 'sm' && (
        <div className="flex flex-col gap-5 px-4 sm:px-6 py-6 md:hidden">
          {visibleImages.map((item, originalIndex) => (
            <div
              key={originalIndex}
              id={`gallery-item-mobile-${originalIndex}`}
              className={`group/tile ${isVideo(item.url) ? 'cursor-pointer' : 'cursor-zoom-in'} relative scroll-mt-24`}
              onClick={() => onImageClick(originalIndex)}
            >
              <div className="bg-white/5 border border-white/10 rounded-xl overflow-hidden p-1 hover:border-[#48ABBF]/40 transition-colors duration-300 shadow-xl">
                <AssetWithFade 
                  src={!isVideo(item.url) && item.thumbnailUrl ? item.thumbnailUrl : item.url} 
                  alt={`${group.title} ${originalIndex + 1}`} 
                  className="w-full h-auto object-contain rounded-lg" 
                  onConverted={(newUrl) => onConverted(item.url, newUrl)}
                  poster={item.thumbnailUrl}
                  eager={originalIndex < 4}
                />
                {(item.date || item.description) && (
                  <div className="px-4 py-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    {item.date && (
                      <span className="text-[#48ABBF] text-[12px] font-black uppercase tracking-[0.2em] whitespace-nowrap">
                        {item.date}
                      </span>
                    )}
                    {item.description && (
                      <p className="text-white text-[16px] sm:text-[18px] leading-snug font-bold">
                        {item.description}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {hasMore && (
        <div ref={loadMoreRef} className="flex justify-center py-8">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => Math.min(group.images.length, prev + GALLERY_PAGE_SIZE))}
            className="px-6 py-3 rounded-full bg-white/5 hover:bg-[#48ABBF] hover:text-[#051C30] border border-white/15 text-white text-sm font-bold tracking-wide transition-all"
          >
            Load More ({group.images.length - visibleCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
}

// ─── GalleryPage Component ──────────────────────────────────────────────────────
export default function GalleryPage({ title, groups: initialGroups }: GalleryPageProps) {
  const [localGroups, setLocalGroups] = useState<ArtGroup[]>(initialGroups);
  const [selectedGroup, setSelectedGroup] = useState<ArtGroup | null>(null);
  const [loadingGroupImages, setLoadingGroupImages] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showFloatingHeader, setShowFloatingHeader] = useState(false);
  const [mountedForPortal, setMountedForPortal] = useState(false);
  const groupImagesCacheRef = useRef<Map<string, Promise<GalleryItem[]>>>(new Map());

  useEffect(() => {
    setMountedForPortal(true);
  }, []);

  useEffect(() => {
    const onHeaderVisibility = (e: Event) => {
      const customEvent = e as CustomEvent<{ visible?: boolean }>;
      setShowFloatingHeader(Boolean(customEvent.detail?.visible));
    };
    window.addEventListener('subpageHeaderVisibility', onHeaderVisibility);
    return () => window.removeEventListener('subpageHeaderVisibility', onHeaderVisibility);
  }, []);

  const ensureGroupImages = useCallback(async (group: ArtGroup): Promise<GalleryItem[]> => {
    if (group.images.length > 0 || (group.imageCount !== undefined && group.imageCount === 0)) {
      return group.images;
    }
    let promise = groupImagesCacheRef.current.get(group.id);
    if (!promise) {
      promise = getPortfolioGroupImages(group.id).catch(() => []);
      groupImagesCacheRef.current.set(group.id, promise);
    }
    const fetched = await promise;
    setLocalGroups(prev => prev.map(g => (g.id === group.id ? { ...g, images: fetched } : g)));
    setSelectedGroup(prev => (prev && prev.id === group.id ? { ...prev, images: fetched } : prev));
    return fetched;
  }, []);

  useEffect(() => {
    if (lightboxIndex === null) return;
    getCachedIsAdmin().then(setIsAdmin);
  }, [lightboxIndex]);
  
  const searchParams = useSearchParams();
  const router = useRouter();

  // Handle Initial Deep Link (by Title/Slug)
  useEffect(() => {
    const groupSlug = searchParams.get('id');
    if (groupSlug) {
      const targetSlug = groupSlug.toLowerCase();
      const group = localGroups.find(g => {
        const currentSlug = g.title
          .replace(/&/g, 'and')
          .replace(/[^a-zA-Z0-9]/g, '-')
          .replace(/-+/g, '-')
          .replace(/^-|-$/g, '')
          .toLowerCase();
        return currentSlug === targetSlug;
      });
      if (group) {
        setSelectedGroup(group);
        if (group.images.length === 0 && (group.imageCount ?? 0) > 0) {
          setLoadingGroupImages(true);
          ensureGroupImages(group).finally(() => setLoadingGroupImages(false));
        }
      }
    }
  }, [searchParams, localGroups, ensureGroupImages]);

  const handleImageConverted = useCallback((oldUrl: string, newUrl: string) => {
    setLocalGroups(prev => prev.map(g => {
      let updated = false;
      let newCover = g.coverImage;
      let newImages = [...g.images];

      if (g.coverImage === oldUrl) {
        newCover = newUrl;
        updated = true;
      }
      newImages = newImages.map(img => {
        const url = typeof img === 'string' ? img : img.url;
        if (url === oldUrl) {
          updated = true;
          return { ...(typeof img === 'string' ? {} : img), url: newUrl };
        }
        return img;
      });

      if (updated) {
        const updatedGroup = { ...g, coverImage: newCover, images: newImages };
        // If this group is currently selected, update it too
        if (selectedGroup?.id === g.id) {
          setSelectedGroup(updatedGroup);
        }
        return updatedGroup;
      }
      return g;
    }));
  }, [selectedGroup]);

  const handleNext = useCallback(() => {
    if (lightboxIndex !== null && selectedGroup) {
      setLightboxIndex((lightboxIndex + 1) % selectedGroup.images.length);
    }
  }, [lightboxIndex, selectedGroup]);

  const handlePrev = useCallback(() => {
    if (lightboxIndex !== null && selectedGroup) {
      setLightboxIndex((lightboxIndex - 1 + selectedGroup.images.length) % selectedGroup.images.length);
    }
  }, [lightboxIndex, selectedGroup]);

  const handleOpenLightbox = useCallback((idx: number) => {
    setLightboxIndex(idx);
    window.history.pushState({ lightbox: true }, '', window.location.href);
  }, []);

  const handleClose = useCallback(() => {
    const lastIndex = lightboxIndex;
    setLightboxIndex(null);

    if (window.history.state?.lightbox) {
      window.history.back();
    }

    // Give the browser a moment to restore scroll ability before jumping
    if (lastIndex !== null) {
      setTimeout(() => {
        const el = document.getElementById(`gallery-item-${lastIndex}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 50);
    }
  }, [lightboxIndex]);

  // Handle browser Back button cleanly: Lightbox -> Group List -> Home
  useEffect(() => {
    const onPopState = () => {
      if (lightboxIndex !== null) {
        setLightboxIndex(null);
        return;
      }
      const url = new URL(window.location.href);
      if (!url.searchParams.get('id')) {
        setSelectedGroup(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [lightboxIndex]);

  function handleSelect(group: ArtGroup) {
    setSelectedGroup(group);
    setShowFloatingHeader(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (group.images.length === 0 && (group.imageCount ?? 0) > 0) {
      setLoadingGroupImages(true);
      ensureGroupImages(group).finally(() => setLoadingGroupImages(false));
    }
    // Update URL with formatted Slug
    const slug = group.title
      .replace(/&/g, 'and')
      .replace(/[^a-zA-Z0-9]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    const url = new URL(window.location.href);
    url.searchParams.set('id', slug);
    window.history.pushState({}, '', url.toString());
  }

  function handleBack() {
    setShowFloatingHeader(false);
    if (selectedGroup) {
      setSelectedGroup(null);
      window.scrollTo({ top: 0, behavior: 'instant' });
      // Clear URL param
      const url = new URL(window.location.href);
      url.searchParams.delete('id');
      window.history.pushState({}, '', url.toString());
    } else {
      router.push('/');
    }
  }

  const headerTitle = selectedGroup ? selectedGroup.title : title;

  return (
    <div className="relative w-full min-h-screen bg-[#051C30] overflow-hidden">
      {/* CRITICAL: DO NOT change overflow-hidden on this root div. It is needed for this page. */}
      
      {/* ── Header bar ── */}
      <div className="w-full bg-[#0F314D] relative z-40
        pt-[120px] pb-8 md:pt-[140px] md:pb-10 px-10 md:px-20"
      >
        <div className="relative flex items-center justify-center w-full">
          {/* Back arrow - Always visible */}
          <button
            onClick={handleBack}
            className="absolute left-0 md:left-0 text-[#48ABBF] hover:text-white
              transition-colors z-50"
            aria-label="Back"
          >
            <ArrowLeft size={48} className="md:w-10 md:h-10" />
          </button>

          {/* Title */}
          <h1
            className="font-sans font-bold tracking-tight text-[#48ABBF] text-center text-[24px] sm:text-[28px] md:text-[38px] lg:text-[52px] leading-tight"
          >
            {headerTitle}
          </h1>
        </div>
      </div>

      {/* ── Scroll-Up Floating Header Bar (sits directly beneath sticky Navbar) ── */}
      {mountedForPortal && lightboxIndex === null && createPortal(
        <div
          aria-hidden={!showFloatingHeader}
          className={`fixed left-0 right-0 z-[9500] bg-[#0F314D]/95 backdrop-blur-md border-b border-white/10 shadow-xl py-3.5 md:py-4 px-6 md:px-16 transition-all duration-200 ease-out motion-reduce:transition-none ${
            showFloatingHeader
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
          }`}
          style={{
            top: 'var(--subpage-nav-height, 0px)',
            transform: showFloatingHeader
              ? 'translateY(0)'
              : 'translateY(calc(-100% - var(--subpage-nav-height, 80px)))',
          }}
        >
          <div className="relative flex items-center justify-center w-full">
            <button
              type="button"
              tabIndex={showFloatingHeader ? 0 : -1}
              onClick={handleBack}
              className="absolute left-0 text-[#48ABBF] hover:text-white transition-colors p-1 -ml-1"
              aria-label="Back"
            >
              <ArrowLeft size={32} className="md:w-9 md:h-9" />
            </button>

            <button
              type="button"
              tabIndex={showFloatingHeader ? 0 : -1}
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="font-sans font-bold tracking-tight text-[#48ABBF] hover:text-[#3FE2FF] transition-colors text-center text-[18px] sm:text-[22px] md:text-[28px] lg:text-[32px] leading-tight px-12 truncate max-w-full"
              title="Back to top"
            >
              {headerTitle}
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* ── Side circles ── */}
      <div className="absolute left-0 top-[280px] md:top-[320px] pointer-events-none select-none z-20">
        <img src="/vectors/page_left_side.webp" alt="" loading="lazy" decoding="async" className="w-[90px] md:w-[110px] lg:w-[130px] h-auto" />
      </div>
      <div className="absolute right-0 top-[280px] md:top-[320px] pointer-events-none select-none z-20">
        <img src="/vectors/page_right_side.webp" alt="" loading="lazy" decoding="async" className="w-[90px] md:w-[110px] lg:w-[130px] h-auto" />
      </div>

      {/* ── Content ── */}
      <div className="relative z-30">
        {selectedGroup ? (
          loadingGroupImages && selectedGroup.images.length === 0 ? (
            <div className="max-w-[1920px] mx-auto px-6 md:px-12 lg:px-16 py-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="aspect-[4/3] rounded-lg bg-white/5 border border-white/10" />
              ))}
            </div>
          ) : (
            <GroupDetailView 
              group={selectedGroup} 
              onImageClick={handleOpenLightbox} 
              onConverted={handleImageConverted}
            />
          )
        ) : (
          <div className="w-full max-w-[1920px] mx-auto px-6 md:px-12 lg:px-16 py-10 md:py-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8 lg:gap-9">
            {localGroups.map((group, idx) => (
              <GroupCard
                key={group.id}
                group={group}
                onSelect={() => handleSelect(group)}
                onPrefetch={() => { void ensureGroupImages(group); }}
                onConverted={handleImageConverted}
                eager={idx < 4}
              />
            ))}
          </div>
        )}
      </div>

      {lightboxIndex !== null && selectedGroup && (
        <Lightbox 
          images={selectedGroup.images} 
          currentIndex={lightboxIndex} 
          isAdmin={isAdmin}
          onClose={handleClose}
          onNext={handleNext}
          onPrev={handlePrev}
        />
      )}

      <Footer />
    </div>
  );
}
