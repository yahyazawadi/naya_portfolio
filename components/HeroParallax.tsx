"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import Image from "next/image";

const layers = [
  { src: "/images/city1.webp", speed: -0.05, z: 20 },
  { src: "/images/city2.webp", speed: -0.3, z: 21 },
  { src: "/images/city3.webp", speed: -0.7, z: 22 },
  { src: "/images/city4.webp", speed: -1.2, z: 23 },
];

// Doubled glare instances for high-density bokeh sky
const glareLayers = [
  // Upper section
  { left: '2%', top: '2%', scale: 0.8, opacity: 0.4 },
  { left: '15%', top: '12%', scale: 0.7, opacity: 0.3 },
  { left: '10%', top: '5%', scale: 0.9, opacity: 0.5 },
  { left: '40%', top: '15%', scale: 0.9, opacity: 0.3 },
  { left: '70%', top: '10%', scale: 0.5, opacity: 0.6 },
  { left: '90%', top: '25%', scale: 0.2, opacity: 0.4 },
  // Middle section
  { left: '20%', top: '45%', scale: 1.1, opacity: 0.3 },
  { left: '55%', top: '60%', scale: 1.4, opacity: 0.4 },
  { left: '80%', top: '40%', scale: 0.9, opacity: 0.5 },
  { left: '5%', top: '55%', scale: 0.3, opacity: 0.3 },
  // Bottom section (enters during scroll)
  { left: '-15%', top: '100%', scale: 0.9, opacity: 0.4 },
  { left: '30%', top: '120%', scale: 0.9, opacity: 0.5 },
  { left: '60%', top: '110%', scale: 0.7, opacity: 0.3 },
  { left: '95%', top: '135%', scale: 0.8, opacity: 0.5 },
  { left: '15%', top: '145%', scale: 0.9, opacity: 0.4 },
  { left: '45%', top: '160%', scale: 1.2, opacity: 0.4 },
  { left: '75%', top: '175%', scale: 0.8, opacity: 0.3 },
  { left: '5%', top: '190%', scale: 1.5, opacity: 0.5 },
  { left: '85%', top: '155%', scale: 0.6, opacity: 0.4 },
  { left: '40%', top: '210%', scale: 1.1, opacity: 0.3 },
  { left: '65%', top: '230%', scale: 0.9, opacity: 0.4 },
];

// Dense cloud reveal: Balanced layers below the character's feet
const cloudGroups = [
  { count: 4, margin: "-mt-[30vw]" },
  { count: 4, margin: "-mt-[45vw]" },
  { count: 4, margin: "-mt-[45vw]" },
  { count: 4, margin: "-mt-[45vw]" },
  { count: 4, margin: "-mt-[45vw]" },
  { count: 4, margin: "-mt-[45vw]" },
  { count: 4, margin: "-mt-[45vw]" },
];

const STEPS = [0, 350, 1480];
const HALF_WHEEL = 100; // Start clouds almost immediately
const FULL_ROTATION = 200; // Start Naya reveal much sooner
const NAYA_STUCK_THRESHOLD = 450; // Adjusted for earlier arrival

export default function HeroParallax() {
  const [isDesktop, setIsDesktop] = useState(true);
  const [currentStep, setCurrentStep] = useState(0);

  const scrollYRef = useRef(0);
  const smoothScrollRef = useRef(0);
  const winHeightRef = useRef(1000);
  const stepRef = useRef(0);
  const isAnimatingRef = useRef(false);
  const isHeroDoneRef = useRef(false);
  const requestRef = useRef<number | undefined>(undefined);

  // Direct DOM refs — updated inside rAF with zero React re-renders
  const overlayRef = useRef<HTMLDivElement>(null);
  const citySectionRef = useRef<HTMLDivElement>(null);
  const glareRefs = useRef<(HTMLDivElement | null)[]>([]);
  const layerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const cloudPillarRef = useRef<HTMLDivElement>(null);
  const nayaContainerRef = useRef<HTMLDivElement>(null);
  const nayaCirclesRef = useRef<HTMLImageElement>(null);
  const nayaImgRef = useRef<HTMLDivElement>(null);

  const applyFrame = useCallback((smoothScroll: number) => {
    const isPastHero = smoothScroll > 1400; // Triggers before STEPS[3]=1500 asymptote

    if (isPastHero !== isHeroDoneRef.current) {
      isHeroDoneRef.current = isPastHero;
      if (isPastHero && window.innerWidth > 1024) {
        document.documentElement.classList.add('hero-done');
      } else {
        document.documentElement.classList.remove('hero-done');
      }
    }

    const overlay = overlayRef.current;
    if (overlay) {
      const overlayFade = smoothScroll > 900
        ? Math.max(0, 1 - (smoothScroll - 900) / 500)
        : 1;
      overlay.style.display = isPastHero ? 'none' : 'block';
      overlay.style.opacity = String(overlayFade);
    }

    if (isPastHero) return;

    const totalScrollHeight = winHeightRef.current * 1.4; // Reduced overall scroll distance
    const globalProgress = Math.min(Math.max(smoothScroll / totalScrollHeight, 0), 1);
    const cloudActiveScroll = Math.max(0, smoothScroll - HALF_WHEEL);
    const cloudOpacity = 0.5 + Math.min(cloudActiveScroll / 300, 0.5);
    const nayaProgress = Math.min(Math.max((smoothScroll - FULL_ROTATION) / 150, 0), 1);
    const nayaOpacity = Math.min(Math.max((smoothScroll - FULL_ROTATION) / 80, 0), 1);
    const nayaStuckOffset = Math.max(0, smoothScroll - NAYA_STUCK_THRESHOLD);

    // 1. City skyline & lens flares
    const citySection = citySectionRef.current;
    if (citySection) {
      const cityOpacity = 1 - nayaProgress;
      citySection.style.opacity = String(cityOpacity);
      citySection.style.visibility = cityOpacity <= 0 ? 'hidden' : 'visible';
    }

    if (nayaProgress < 1) {
      for (let i = 0; i < glareLayers.length; i++) {
        const el = glareRefs.current[i];
        if (el) {
          el.style.transform = `translate3d(0, ${globalProgress * -15000}px, 0) scale(${glareLayers[i].scale * 0.85})`;
        }
      }

      for (let i = 0; i < layers.length; i++) {
        const el = layerRefs.current[i];
        if (el) {
          el.style.transform = `translate3d(0, ${globalProgress * layers[i].speed * 400}px, 0) scale(${1 + globalProgress * 0.15})`;
        }
      }
    }

    // 2. Cloud pillar
    const cloudPillar = cloudPillarRef.current;
    if (cloudPillar) {
      cloudPillar.style.transform = `translate3d(0, -${cloudActiveScroll * 4.5}px, 0) scale(0.85)`;
      cloudPillar.style.opacity = String(cloudOpacity);
    }

    // 3. Naya & circles
    const nayaContainer = nayaContainerRef.current;
    if (nayaContainer) {
      nayaContainer.style.transform = `translate3d(0, ${(1 - nayaProgress) * 100}vh, 0) translate3d(0, -${nayaStuckOffset * 4.5}px, 0) scale(${(1 + globalProgress * 0.1) * 0.85})`;
      nayaContainer.style.opacity = String(nayaOpacity);
    }

    const nayaCircles = nayaCirclesRef.current;
    if (nayaCircles) {
      nayaCircles.style.opacity = String(0.6 + nayaProgress * 0.4);
    }

    const nayaImg = nayaImgRef.current;
    if (nayaImg) {
      nayaImg.style.transform = `translate3d(0, ${globalProgress * -150}px, 0)`;
    }
  }, []);

  useEffect(() => {
    const handleResize = () => {
      const desktop = window.innerWidth > 1024;
      setIsDesktop(desktop);
      winHeightRef.current = window.innerHeight;
      if (!desktop) {
        document.documentElement.classList.remove('hero-done');
        isHeroDoneRef.current = false;
      } else {
        applyFrame(smoothScrollRef.current);
      }
    };
    handleResize();
    window.addEventListener("resize", handleResize);

    const handleScroll = () => {
      const y = window.scrollY;
      if (y > 0) {
        scrollYRef.current = y + STEPS[STEPS.length - 1];
        // Sync step if we scroll into the portfolio
        if (stepRef.current !== STEPS.length - 1) {
          stepRef.current = STEPS.length - 1;
          setCurrentStep(STEPS.length - 1);
        }
      }
    };

    const handleWheel = (e: WheelEvent) => {
      const isAtTop = window.scrollY <= 5;

      if (isAtTop) {
        if (e.deltaY > 0 && stepRef.current < STEPS.length - 1) {
          e.preventDefault();
          if (!isAnimatingRef.current) {
            isAnimatingRef.current = true;
            stepRef.current += 1;
            setCurrentStep(stepRef.current);
            scrollYRef.current = STEPS[stepRef.current];
            setTimeout(() => { isAnimatingRef.current = false; }, 600);
          }
        } else if (e.deltaY < 0 && stepRef.current > 0) {
          e.preventDefault();
          if (!isAnimatingRef.current) {
            isAnimatingRef.current = true;
            stepRef.current -= 1;
            setCurrentStep(stepRef.current);
            scrollYRef.current = STEPS[stepRef.current];
            setTimeout(() => { isAnimatingRef.current = false; }, 600);
          }
        }
      }
    };

    const animate = () => {
      const prev = smoothScrollRef.current;
      const diff = scrollYRef.current - prev;

      if (Math.abs(diff) <= 0.1) {
        if (prev !== scrollYRef.current) {
          smoothScrollRef.current = scrollYRef.current;
          applyFrame(scrollYRef.current);
        }
        requestRef.current = undefined;
        return;
      }

      // Slower for first step (cinematic reveal), snappier for the rest
      const factor = prev < 350 ? 0.012 : 0.03;
      const next = prev + diff * factor;
      smoothScrollRef.current = next;
      applyFrame(next);
      requestRef.current = requestAnimationFrame(animate);
    };

    const startAnimation = () => {
      if (requestRef.current === undefined) {
        requestRef.current = requestAnimationFrame(animate);
      }
    };

    const handleScrollSynced = () => {
      handleScroll();
      startAnimation();
    };

    const handleWheelSynced = (e: WheelEvent) => {
      handleWheel(e);
      startAnimation();
    };

    const handleSkipHero = () => {
      stepRef.current = STEPS.length - 1;
      setCurrentStep(STEPS.length - 1);
      scrollYRef.current = STEPS[STEPS.length - 1];
      smoothScrollRef.current = 1500;
      applyFrame(1500); // Push past 1400 immediately to unlock scroll
      if (requestRef.current !== undefined) {
        cancelAnimationFrame(requestRef.current);
        requestRef.current = undefined;
      }
    };

    window.addEventListener("scroll", handleScrollSynced, { passive: true });
    window.addEventListener("wheel", handleWheelSynced, { passive: false });
    window.addEventListener("skipHero", handleSkipHero);

    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", handleScrollSynced);
      window.removeEventListener("wheel", handleWheelSynced);
      window.removeEventListener("skipHero", handleSkipHero);
      if (requestRef.current !== undefined) cancelAnimationFrame(requestRef.current);
    };
  }, [applyFrame]);

  // Clean up hero-done class on unmount
  useEffect(() => {
    return () => {
      document.documentElement.classList.remove('hero-done');
    };
  }, []);

  // Step 2 (dark blue bg) → white navbar text; steps 0 & 1 (light cloud bg) → dark text
  useEffect(() => {
    if (currentStep === 2) {
      document.documentElement.classList.add('hero-step-last');
    } else {
      document.documentElement.classList.remove('hero-step-last');
    }
    return () => {
      document.documentElement.classList.remove('hero-step-last');
    };
  }, [currentStep]);

  // Sync initial DOM styles on mount / switching back to desktop
  useEffect(() => {
    if (isDesktop) {
      applyFrame(smoothScrollRef.current);
    }
  }, [isDesktop, applyFrame]);

  if (!isDesktop) return null;

  return (
    <div className="relative w-full h-0 bg-[#0B1D32]">
      {/* 
        PREVENT SCROLLBAR FLASH:
        This style tag is SSR'd, so the browser sees it BEFORE the first paint.
        It hides the scrollbar on desktop immediately.
      */}
      <style dangerouslySetInnerHTML={{ __html: `
        @media (min-width: 1024px) {
          html:not(.hero-done) { overflow: hidden !important; }
          html:not(.hero-done) body { overflow: hidden !important; }
          html.hero-done { overflow: auto !important; }
        }
      `}} />

      <div
        ref={overlayRef}
        className="fixed inset-0 bg-[#0B1D32] overflow-hidden pointer-events-none"
        style={{
          display: 'block',
          opacity: 1,
          zIndex: 9999
        }}
      >

        {/* 1. CITY SKYLINE & LENS FLARES */}
        <div
          ref={citySectionRef}
          className="absolute inset-0 w-full h-full z-10"
          style={{ opacity: 1 }}
        >

          {/* HIGH-SPEED CITY GLARES (Lens Flares) - Pre-composited doubled flare (21 vs 42 draws) */}
          {glareLayers.map((glare, i) => (
            <div
              key={`glare-${i}`}
              ref={(el) => { glareRefs.current[i] = el; }}
              className="absolute pointer-events-none mix-blend-screen will-change-transform"
              style={{
                left: glare.left,
                top: glare.top,
                zIndex: 25,
                width: '70.2vw',
                marginLeft: '-5.2vw',
                transformOrigin: '53.7% 46.3%',
                transform: `translate3d(0, 0, 0) scale(${glare.scale * 0.85})`,
                opacity: 1.0
              }}
            >
              <img
                src="/images/cityglare_doubled.webp"
                alt=""
                width={2076}
                height={1228}
                className="w-full h-auto block"
                decoding="async"
              />
            </div>
          ))}

          {layers.map((layer, i) => (
            <div
              key={layer.src}
              ref={(el) => { layerRefs.current[i] = el; }}
              className="absolute inset-0 w-full h-full will-change-transform"
              style={{
                zIndex: layer.z,
                transform: 'translate3d(0, 0, 0) scale(1)',
              }}
            >
              <img src={layer.src} alt="" className="w-full h-full object-cover object-top" fetchPriority="high" loading="eager" />
            </div>
          ))}
        </div>

        {/* 2. PROGRESSIVE HYBRID CLOUD PILLAR */}
        <div
          ref={cloudPillarRef}
          className="absolute top-[75%] left-0 w-full z-30 flex flex-col items-center will-change-transform"
          style={{
            transform: 'translate3d(0, 0, 0) scale(0.85)',
            opacity: 0.5
          }}
        >
          <div className="w-full flex flex-col items-center">
            {cloudGroups.map((group, index) => (
              <div
                key={index}
                className={`relative w-full h-[56.25vw] flex justify-center items-center ${index > 0 ? group.margin : ""}`}
              >
                <img
                  src={`/images/cloud_group_${index % 3}.webp`}
                  alt=""
                  width={2600}
                  height={764}
                  className="h-[106.11%] w-auto max-w-none pointer-events-none"
                  loading="eager"
                  decoding="async"
                />
              </div>
            ))}

            <div
              className="w-full h-[100vh] bg-[#0B1D32] -mt-[60vw]"
              style={{ zIndex: -1 }}
            />
          </div>
        </div>

        {/* 3. NAYA & CIRCLES */}
        <div
          ref={nayaContainerRef}
          className="absolute inset-0 z-40 flex items-center justify-center pt-0 mt-0 will-change-transform"
          style={{
            transform: 'translate3d(0, 100vh, 0) translate3d(0, 0, 0) scale(0.85)',
            opacity: 0
          }}
        >
          <Image
            ref={nayaCirclesRef}
            src="/vectors/mainpagebackgroundcirclescopy.webp"
            alt=""
            width={1865}
            height={562}
            className="absolute w-[120%] max-w-none h-auto"
            style={{
              opacity: 0.6
            }}
          />
          <div
            ref={nayaImgRef}
            className="relative w-[55%] max-w-[800px] aspect-[1200/1697] z-10 will-change-transform"
            style={{
              transform: 'translate3d(0, 0, 0)',
            }}
          >
            <img
              src="/images/nayaherself_shadow.webp"
              alt="Naya"
              width={1400}
              height={1932}
              className="absolute max-w-none pointer-events-none"
              style={{
                width: '116.6667%',
                left: '-8.3333%',
                top: '-3.5356%',
              }}
              decoding="async"
            />
          </div>
        </div>

      </div>
      {/* 5. PADDING SPACER - Prevents overlap with portfolio content */}

    </div>
  );
}
