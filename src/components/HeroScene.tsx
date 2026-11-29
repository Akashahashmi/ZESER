import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Mic, ArrowRight, Compass } from 'lucide-react';
import { IMAGE_ASSETS } from '../data/demoRestaurants';

interface HeroSceneProps {
  onFindFoodNearMe: () => void;
  onExploreRestaurants: () => void;
  onStartVoice: () => void;
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function easeInQuad(t: number): number {
  return t * t;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export const HeroScene: React.FC<HeroSceneProps> = ({
  onFindFoodNearMe,
  onExploreRestaurants,
  onStartVoice,
}) => {
  const sequenceRef = useRef<HTMLDivElement>(null);
  const leftPanelRef = useRef<HTMLDivElement>(null);
  const lowerPanelRef = useRef<HTMLDivElement>(null);
  const landingSpotRef = useRef<HTMLDivElement>(null);

  const [progress, setProgress] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);
  const [metrics, setMetrics] = useState({
    leftWidth: 640,
    leftHeight: 680,
    lowerWidth: 1120,
    lowerHeight: 540,
    landingCenterX: 560,
    landingCenterY: 380,
  });

  useEffect(() => {
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mqDesktop = window.matchMedia('(min-width: 1024px)');
    const updateFlags = () => {
      setReducedMotion(mqMotion.matches);
      setIsDesktop(mqDesktop.matches);
    };
    updateFlags();
    mqMotion.addEventListener('change', updateFlags);
    mqDesktop.addEventListener('change', updateFlags);
    return () => {
      mqMotion.removeEventListener('change', updateFlags);
      mqDesktop.removeEventListener('change', updateFlags);
    };
  }, []);

  useEffect(() => {
    const measure = () => {
      const leftRect = leftPanelRef.current?.getBoundingClientRect();
      const lowerRect = lowerPanelRef.current?.getBoundingClientRect();
      const spotRect = landingSpotRef.current?.getBoundingClientRect();

      setMetrics({
        leftWidth: leftRect?.width || 640,
        leftHeight: leftRect?.height || 680,
        lowerWidth: lowerRect?.width || 1120,
        lowerHeight: lowerRect?.height || 540,
        landingCenterX:
          lowerRect && spotRect ? spotRect.left - lowerRect.left + spotRect.width / 2 : 560,
        landingCenterY:
          lowerRect && spotRect ? spotRect.top - lowerRect.top + spotRect.height / 2 : 380,
      });
    };

    measure();
    const ro = new ResizeObserver(measure);
    if (leftPanelRef.current) ro.observe(leftPanelRef.current);
    if (lowerPanelRef.current) ro.observe(lowerPanelRef.current);
    if (landingSpotRef.current) ro.observe(landingSpotRef.current);
    window.addEventListener('resize', measure);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setProgress(1);
      return;
    }

    let rafId = 0;
    let ticking = false;

    const computeScroll = () => {
      ticking = false;
      if (!sequenceRef.current || !lowerPanelRef.current) return;
      const seqRect = sequenceRef.current.getBoundingClientRect();
      const lowerRect = lowerPanelRef.current.getBoundingClientRect();

      // Normalized progress: 0 at top of hero, 1 when lower counter scene settles near viewport center
      const startScroll = 0;
      const totalSpan = Math.max(
        420,
        lowerRect.top + window.scrollY - (seqRect.top + window.scrollY) - window.innerHeight * 0.14
      );
      const raw = (window.scrollY - startScroll) / totalSpan;
      setProgress(clamp01(raw));
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        rafId = window.requestAnimationFrame(computeScroll);
      }
    };

    computeScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [reducedMotion]);

  // Choreographed transforms derived from normalized scroll progress [0..1]
  const balloonReleaseT = clamp01(progress / 0.34);
  const balloonLiftY = -easeInQuad(balloonReleaseT) * (metrics.leftHeight * 0.72);
  const balloonScale = 1 - balloonReleaseT * 0.14;
  const balloonOpacity = 1 - clamp01((progress - 0.18) / 0.18);
  const tetherOpacity = 1 - clamp01(progress / 0.08);

  // Hero panel bowl drop (passes behind typography z-20 and exits into gutter)
  const heroDropT = clamp01((progress - 0.04) / 0.52);
  const heroDropAccel = easeInQuad(heroDropT);
  const heroBowlStartX = isDesktop ? metrics.leftWidth * 0.58 : metrics.leftWidth * 0.5;
  const heroBowlStartY = isDesktop ? metrics.leftHeight * 0.41 : metrics.leftHeight * 0.48;
  const heroBowlEndX = isDesktop ? metrics.leftWidth * 1.14 : metrics.leftWidth * 0.62;
  const heroBowlEndY = metrics.leftHeight * 1.18;

  const heroBowlX = heroBowlStartX + (heroBowlEndX - heroBowlStartX) * heroDropT;
  const heroBowlY = heroBowlStartY + (heroBowlEndY - heroBowlStartY) * heroDropAccel;
  const heroBowlScale = 1 - heroDropT * 0.34;
  const heroBowlTilt = heroDropT * 14;
  const heroBowlOpacity = progress > 0.6 ? 0 : 1 - clamp01((progress - 0.5) / 0.08);

  // Lower scene bowl entry & counter landing
  const lowerEnterT = clamp01((progress - 0.44) / 0.44);
  const lowerEase = easeOutCubic(lowerEnterT);
  const lowerSettleT = clamp01((progress - 0.84) / 0.14);
  const settleBounce = Math.sin(lowerSettleT * Math.PI) * 5;

  const lowerStartX = metrics.lowerWidth * 0.16;
  const lowerStartY = -140;
  const lowerBowlX = lowerStartX + (metrics.landingCenterX - lowerStartX) * lowerEase;
  const lowerBowlY =
    lowerStartY + (metrics.landingCenterY - lowerStartY) * lowerEase - settleBounce;
  const lowerBowlScale = 0.72 + 0.28 * lowerEase;
  const lowerBowlTilt = (1 - lowerEase) * -9;
  const lowerBowlOpacity = reducedMotion ? 1 : clamp01((progress - 0.42) / 0.1);
  const landingShadowScale = clamp01((lowerEnterT - 0.55) / 0.45);

  const lowerCopyVisible = reducedMotion || progress >= 0.76;

  return (
    <section id="top" ref={sequenceRef} className="pt-20 sm:pt-24 pb-10 sm:pb-14 px-3 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-5 sm:space-y-6">
        {/* Two-panel cinematic hero with clean inter-panel gutter */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-stretch">
          {/* LEFT PANEL — CINEMATIC NIGHT SKY */}
          <div
            ref={leftPanelRef}
            className="lg:col-span-7 relative overflow-hidden rounded-3xl bg-[#0B1324] text-[#FAF7F2] min-h-[540px] sm:min-h-[600px] lg:min-h-[650px] p-6 sm:p-10 flex flex-col justify-between"
          >
            {/* Atmospheric evening sky glow & soft layered clouds */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_22%,rgba(44,74,132,0.42),transparent_60%),radial-gradient(ellipse_at_20%_85%,rgba(245,166,35,0.12),transparent_55%)]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 right-4 w-72 h-36 rounded-full bg-white/[0.04] blur-2xl animate-zeser-cloud"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-36 -left-16 w-80 h-32 rounded-full bg-[#6B88C4]/[0.08] blur-2xl animate-zeser-cloud"
              style={{ animationDelay: '-7s' }}
            />

            {/* Top eyebrow */}
            <div className="relative z-20 flex items-center justify-between gap-4">
              <p className="text-[11px] sm:text-xs font-semibold tracking-[0.2em] uppercase text-[#F5A623]">
                VOICE-FIRST RESTAURANT INTELLIGENCE
              </p>
            </div>

            {/* Z-10 LAYER: BALLOONS + SUSPENDED BIRYANI BOWL (PASSES BEHIND Z-20 TYPOGRAPHY) */}
            {!reducedMotion && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                {/* Balloon Cluster (detaches & rises off top of sky panel) */}
                <div
                  className="absolute left-0 top-0 will-change-transform"
                  style={{
                    transform: `translate3d(${heroBowlStartX}px, ${
                      heroBowlStartY - 195 + balloonLiftY
                    }px, 0) translate(-50%, -50%) scale(${balloonScale})`,
                    opacity: balloonOpacity,
                  }}
                >
                  <div className={progress < 0.03 ? 'animate-zeser-bob' : ''}>
                    <svg
                      width="196"
                      height="180"
                      viewBox="0 0 196 180"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      className="drop-shadow-[0_18px_24px_rgba(0,0,0,0.45)]"
                    >
                      <defs>
                        <radialGradient id="bIvory" cx="35%" cy="30%" r="70%">
                          <stop offset="0%" stopColor="#FFFDF9" />
                          <stop offset="65%" stopColor="#EAE0D0" />
                          <stop offset="100%" stopColor="#B8AB96" />
                        </radialGradient>
                        <radialGradient id="bSaffron" cx="32%" cy="28%" r="72%">
                          <stop offset="0%" stopColor="#FFD26A" />
                          <stop offset="60%" stopColor="#F5A623" />
                          <stop offset="100%" stopColor="#B86B07" />
                        </radialGradient>
                        <radialGradient id="bTerracotta" cx="35%" cy="30%" r="72%">
                          <stop offset="0%" stopColor="#F19868" />
                          <stop offset="65%" stopColor="#D36330" />
                          <stop offset="100%" stopColor="#893412" />
                        </radialGradient>
                        <radialGradient id="bNavy" cx="35%" cy="30%" r="72%">
                          <stop offset="0%" stopColor="#6D86B8" />
                          <stop offset="65%" stopColor="#354A75" />
                          <stop offset="100%" stopColor="#1B2845" />
                        </radialGradient>
                      </defs>

                      {/* Tethers fading on release */}
                      <g style={{ opacity: tetherOpacity }}>
                        <path d="M56 104 Q76 142 94 176" stroke="#D8C8AE" strokeWidth="1.2" strokeOpacity="0.7" />
                        <path d="M138 102 Q118 140 102 176" stroke="#D8C8AE" strokeWidth="1.2" strokeOpacity="0.7" />
                        <path d="M98 96 L98 176" stroke="#F5D399" strokeWidth="1.35" strokeOpacity="0.85" />
                      </g>

                      {/* Back navy balloon */}
                      <ellipse cx="122" cy="48" rx="28" ry="34" fill="url(#bNavy)" />
                      {/* Left ivory balloon */}
                      <ellipse cx="56" cy="64" rx="31" ry="38" fill="url(#bIvory)" />
                      {/* Right terracotta balloon */}
                      <ellipse cx="138" cy="66" rx="29" ry="35" fill="url(#bTerracotta)" />
                      {/* Center-front hero saffron balloon */}
                      <ellipse cx="97" cy="52" rx="35" ry="43" fill="url(#bSaffron)" />
                      <path
                        d="M84 23 C79 34 79 48 83 60"
                        stroke="white"
                        strokeOpacity="0.35"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                </div>

                {/* Falling 3D Biryani Bowl (cutout PNG with dynamic shadow) */}
                <div
                  className="absolute left-0 top-0 will-change-transform"
                  style={{
                    transform: `translate3d(${heroBowlX}px, ${heroBowlY}px, 0) translate(-50%, -50%) scale(${heroBowlScale}) rotate(${heroBowlTilt}deg)`,
                    opacity: heroBowlOpacity,
                  }}
                >
                  <div className={progress < 0.03 ? 'animate-zeser-bob' : ''}>
                    <img
                      src={IMAGE_ASSETS.floatingBowl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-48 sm:w-56 lg:w-64 h-auto select-none drop-shadow-[0_26px_34px_rgba(0,0,0,0.6)]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Reduced-motion static fallback */}
            {reducedMotion && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-8 top-24 z-10 opacity-90 hidden sm:block"
              >
                <img
                  src={IMAGE_ASSETS.floatingBowl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-52 h-auto drop-shadow-[0_20px_28px_rgba(0,0,0,0.55)]"
                />
              </div>
            )}

            {/* Z-20 LAYER: LARGE HERO TYPOGRAPHY (BOWL PASSES BEHIND THIS TEXT) */}
            <div className="relative z-20 mt-auto pt-44 sm:pt-48 max-w-xl">
              <h1
                className="font-display font-extrabold tracking-tight text-[#FAF7F2] leading-[1.02]"
                style={{ fontSize: 'clamp(2.45rem, 4.6vw, 4.15rem)', textWrap: 'balance' }}
              >
                Good food. No friction.
              </h1>
              <p className="mt-4 sm:mt-5 text-base sm:text-lg text-[#FAF7F2]/85 leading-relaxed max-w-md">
                Tell us what you&apos;re craving. Discover the right places, explore menus, and build
                your order through a conversation.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onStartVoice}
                  className="inline-flex items-center gap-2.5 rounded-xl bg-[#FAF7F2]/10 hover:bg-[#FAF7F2]/18 border border-[#FAF7F2]/20 px-4 py-2.5 text-sm font-medium text-[#FAF7F2] transition-colors min-h-[44px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5A623]"
                >
                  <Mic className="w-4 h-4 text-[#F5A623]" aria-hidden="true" />
                  <span>Just say what you&apos;re craving.</span>
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT PANEL — SAFFRON FOOD DISCOVERY CARD */}
          <div className="lg:col-span-5 relative overflow-hidden rounded-3xl bg-[#F5A623] text-[#0B1324] p-6 sm:p-8 flex flex-col justify-between min-h-[460px] lg:min-h-[650px]">
            <div className="relative z-10">
              <div className="aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#E3930F]">
                <img
                  src={IMAGE_ASSETS.saffronFeast}
                  alt="Indian saffron biryani, crisp masala dosa, and paneer tikka served on a warm saffron cloth"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="relative z-10 mt-6 flex flex-col justify-end">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#0B1324]/75">
                Every Order, Understood
              </p>
              <h2
                className="mt-2 font-display font-bold tracking-tight text-[#0B1324] leading-[1.12]"
                style={{ fontSize: 'clamp(1.65rem, 2.5vw, 2.2rem)', textWrap: 'balance' }}
              >
                Your next favourite meal is closer.
              </h2>

              <div className="mt-6 flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-3">
                <button
                  type="button"
                  onClick={onFindFoodNearMe}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1324] px-5 py-3 text-sm font-semibold text-[#FAF7F2] hover:bg-[#172542] transition-colors min-h-[44px] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B1324]"
                >
                  <MapPin className="w-4 h-4 text-[#F5A623]" aria-hidden="true" />
                  <span>Find food near me</span>
                </button>

                <button
                  type="button"
                  onClick={onExploreRestaurants}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FAF7F2]/85 hover:bg-[#FAF7F2] px-5 py-3 text-sm font-semibold text-[#0B1324] transition-colors min-h-[44px] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B1324]"
                >
                  <Compass className="w-4 h-4" aria-hidden="true" />
                  <span>Explore restaurants</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* LOWER SCENE — SUNLIT COUNTER LANDING STAGE */}
        <div
          ref={lowerPanelRef}
          className="relative overflow-hidden rounded-3xl border border-[#0B1324]/10 bg-[#F2ECE1]"
        >
          <div className="relative min-h-[420px] sm:min-h-[490px] lg:min-h-[540px] w-full">
            <img
              src={IMAGE_ASSETS.lowerCounter}
              alt="Sunlit teakwood dining counter with brass raita and mint chutney bowls"
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#0B1324]/85 via-[#0B1324]/45 to-transparent"
            />

            {/* Calibrated Landing Zone on the open wooden counter foreground */}
            <div
              ref={landingSpotRef}
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 bottom-[14%] sm:bottom-[15%] -translate-x-1/2 w-40 h-28"
            />

            {/* Synchronized Bowl Entering From Gutter & Settling On Counter */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-0 z-20 will-change-transform"
              style={{
                transform: `translate3d(${lowerBowlX}px, ${lowerBowlY}px, 0) translate(-50%, -50%) scale(${lowerBowlScale}) rotate(${lowerBowlTilt}deg)`,
                opacity: lowerBowlOpacity,
              }}
            >
              <div className="relative flex flex-col items-center">
                <img
                  src={IMAGE_ASSETS.floatingBowl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-40 sm:w-48 lg:w-56 h-auto select-none relative z-10"
                />
                <div
                  className="w-36 sm:w-44 h-5 rounded-full bg-black/45 blur-md -mt-4 transition-opacity duration-200"
                  style={{
                    opacity: landingShadowScale,
                    transform: `scale(${0.8 + landingShadowScale * 0.25})`,
                  }}
                />
              </div>
            </div>

            {/* Lower Scene Headline & Copy (Reveals after bowl lands) */}
            <div className="relative z-30 flex flex-col justify-center min-h-[420px] sm:min-h-[490px] lg:min-h-[540px] p-6 sm:p-10 lg:p-14 max-w-xl">
              <div
                className="transition-all duration-500 ease-out"
                style={{
                  opacity: lowerCopyVisible ? 1 : 0,
                  transform: lowerCopyVisible ? 'translate3d(0, 0, 0)' : 'translate3d(0, 18px, 0)',
                }}
              >
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F5A623]">
                  From craving to table
                </p>
                <h2
                  className="mt-2 font-display font-extrabold tracking-tight text-[#FAF7F2] leading-[1.08]"
                  style={{ fontSize: 'clamp(2rem, 3.6vw, 3.1rem)', textWrap: 'balance' }}
                >
                  Your cravings, understood.
                </h2>
                <p className="mt-4 text-base sm:text-lg text-[#FAF7F2]/90 leading-relaxed max-w-md">
                  From the first search to the final order confirmation, food discovery should feel
                  effortless.
                </p>
                <div className="mt-6">
                  <button
                    type="button"
                    onClick={onStartVoice}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#F5A623] px-5 py-3 text-sm font-semibold text-[#0B1324] hover:bg-[#e59817] transition-colors min-h-[44px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FAF7F2]"
                  >
                    <span>Start speaking with ZESER</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
