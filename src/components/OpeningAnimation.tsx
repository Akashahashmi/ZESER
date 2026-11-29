import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';

interface OpeningAnimationProps {
  onStartExit?: () => void;
  onComplete: () => void;
}

const FLOATING_PARTICLES = [
  { left: '18%', top: '64%', size: 4, delay: '0s', color: '#22D3EE', glow: 'rgba(34,211,238,0.75)' },
  { left: '29%', top: '38%', size: 3.5, delay: '0.18s', color: '#A78BFA', glow: 'rgba(167,139,250,0.75)' },
  { left: '42%', top: '70%', size: 5, delay: '0.1s', color: '#67E8F9', glow: 'rgba(103,232,249,0.7)' },
  { left: '54%', top: '31%', size: 3.5, delay: '0.32s', color: '#8B5CF6', glow: 'rgba(139,92,246,0.75)' },
  { left: '66%', top: '65%', size: 4.5, delay: '0.06s', color: '#22D3EE', glow: 'rgba(34,211,238,0.7)' },
  { left: '77%', top: '43%', size: 3.5, delay: '0.28s', color: '#C4B5FD', glow: 'rgba(196,181,253,0.7)' },
  { left: '36%', top: '26%', size: 3, delay: '0.42s', color: '#A78BFA', glow: 'rgba(167,139,250,0.65)' },
  { left: '62%', top: '24%', size: 3, delay: '0.22s', color: '#67E8F9', glow: 'rgba(103,232,249,0.65)' },
  { left: '82%', top: '60%', size: 4, delay: '0.14s', color: '#8B5CF6', glow: 'rgba(139,92,246,0.7)' },
];

export const OpeningAnimation: React.FC<OpeningAnimationProps> = ({
  onStartExit,
  onComplete,
}) => {
  const [exiting, setExiting] = useState(false);
  const [reducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  const timersRef = useRef<number[]>([]);
  const completedRef = useRef(false);
  const onStartExitRef = useRef(onStartExit);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onStartExitRef.current = onStartExit;
    onCompleteRef.current = onComplete;
  }, [onStartExit, onComplete]);

  const clearScheduledTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    const exitDelayMs = reducedMotion ? 450 : 2100;
    const doneDelayMs = reducedMotion ? 750 : 2650;

    const exitTimer = window.setTimeout(() => {
      if (completedRef.current) return;
      setExiting(true);
      onStartExitRef.current?.();
    }, exitDelayMs);

    const doneTimer = window.setTimeout(() => {
      if (completedRef.current) return;
      completedRef.current = true;
      onCompleteRef.current();
    }, doneDelayMs);

    timersRef.current = [exitTimer, doneTimer];

    return () => {
      clearScheduledTimers();
    };
  }, [reducedMotion]);

  const handleSkip = () => {
    if (completedRef.current || exiting) return;
    clearScheduledTimers();
    setExiting(true);
    onStartExitRef.current?.();
    const skipDoneTimer = window.setTimeout(() => {
      if (completedRef.current) return;
      completedRef.current = true;
      onCompleteRef.current();
    }, reducedMotion ? 140 : 280);
    timersRef.current.push(skipDoneTimer);
  };

  const handleSkipRef = useRef(handleSkip);
  handleSkipRef.current = handleSkip;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSkipRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <motion.div
      role="region"
      aria-label="ZESER opening animation"
      initial={{ opacity: 1, y: 0 }}
      animate={exiting ? { opacity: 0, y: -28 } : { opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0.24 : 0.55, ease: [0.22, 1, 0.36, 1] }}
      className={`fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden bg-[#0B1324] text-[#FAF7F2] px-6 select-none ${
        exiting ? 'pointer-events-none' : ''
      }`}
    >
      {/* Subtle cyan & violet ambient radial aura matching dark ZESER surface */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_42%_45%,rgba(34,211,238,0.18),transparent_54%),radial-gradient(ellipse_at_60%_55%,rgba(139,92,246,0.22),transparent_58%)]"
      />

      {/* Restrained floating cyan/violet particles */}
      {!reducedMotion && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {FLOATING_PARTICLES.map((p, idx) => (
            <span
              key={idx}
              className="absolute rounded-full animate-zeser-intro-mote"
              style={{
                left: p.left,
                top: p.top,
                width: `${p.size}px`,
                height: `${p.size}px`,
                backgroundColor: p.color,
                animationDelay: p.delay,
                boxShadow: `0 0 14px ${p.glow}`,
              }}
            />
          ))}
        </div>
      )}

      {/* Center Stage: Wordmark slide/fade + Cyan/Violet Glow + Soft Light Sweep + Tagline */}
      <div className="relative flex flex-col items-center text-center max-w-lg">
        {/* Subtle cyan-to-violet halo behind the ZESER wordmark */}
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: reducedMotion ? 0.2 : 0.9, ease: 'easeOut' }}
          className="pointer-events-none absolute -inset-x-16 -inset-y-10 rounded-full bg-gradient-to-r from-[#22D3EE]/24 via-[#8B5CF6]/26 to-[#22D3EE]/22 blur-3xl"
        />

        {/* Wordmark sliding and fading into view with soft light sweep */}
        <motion.div
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 22, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: reducedMotion ? 0.2 : 0.72, ease: [0.22, 1, 0.36, 1] }}
          className="relative overflow-hidden px-4 py-1"
        >
          <span className="font-display text-5xl sm:text-6xl md:text-7xl font-extrabold tracking-[0.14em] text-[#FAF7F2]">
            ZESER
          </span>

          {!reducedMotion && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-[#67E8F9]/35 to-transparent animate-zeser-intro-sweep"
            />
          )}
        </motion.div>

        {/* Subtle cyan-violet accent hairline */}
        <motion.div
          aria-hidden="true"
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{
            duration: reducedMotion ? 0.2 : 0.5,
            delay: reducedMotion ? 0.05 : 0.45,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="mt-4 h-[1.5px] w-16 origin-center rounded-full bg-gradient-to-r from-[#22D3EE] via-[#A78BFA] to-[#F5A623]"
        />

        {/* Tagline Reveal */}
        <motion.p
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: reducedMotion ? 0.2 : 0.55,
            delay: reducedMotion ? 0.08 : 0.65,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="mt-4 text-xs sm:text-sm font-semibold uppercase tracking-[0.26em] text-[#FAF7F2]/90"
        >
          Every Order, Understood.
        </motion.p>
      </div>

      {/* Skip Intro Control */}
      <button
        type="button"
        onClick={handleSkip}
        className="absolute bottom-7 right-6 sm:bottom-8 sm:right-8 rounded-xl border border-[#FAF7F2]/25 bg-[#FAF7F2]/10 hover:bg-[#FAF7F2]/18 px-4 py-2 text-xs font-semibold text-[#FAF7F2] transition-colors min-h-[38px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
      >
        Skip intro
      </button>
    </motion.div>
  );
};
