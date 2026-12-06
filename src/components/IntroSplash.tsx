import React, { useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { obsidianBackdrop } from '../lib/assets';

interface IntroSplashProps {
  onComplete: () => void;
}

export const IntroSplash: React.FC<IntroSplashProps> = ({ onComplete }) => {
  const shouldReduceMotion = useReducedMotion();

  useEffect(() => {
    const duration = shouldReduceMotion ? 700 : 2250;
    const timer = setTimeout(() => {
      onComplete();
    }, duration);
    return () => clearTimeout(timer);
  }, [onComplete, shouldReduceMotion]);

  return (
    <motion.div
      data-testid="intro-splash"
      initial={{ opacity: 1 }}
      exit={{
        opacity: 0,
        y: shouldReduceMotion ? 0 : -26,
        scale: shouldReduceMotion ? 1 : 1.02,
      }}
      transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#070908] px-6 text-[#F6F3EC]"
    >
      {/* Subtle architectural backdrop shimmer */}
      <motion.img
        src={obsidianBackdrop}
        alt=""
        aria-hidden="true"
        initial={shouldReduceMotion ? { opacity: 0.28 } : { opacity: 0, scale: 1.08 }}
        animate={{ opacity: 0.32, scale: 1 }}
        transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#070908]/88 via-[#070908]/72 to-[#070908]/95"
      />

      {/* Ambient Champagne Gold & Emerald radial halos */}
      <motion.div
        aria-hidden="true"
        initial={shouldReduceMotion ? { opacity: 0.35 } : { opacity: 0, scale: 0.6 }}
        animate={{ opacity: 0.4, scale: 1 }}
        transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none absolute h-[420px] w-[420px] rounded-full blur-[120px]"
        style={{ background: 'radial-gradient(circle, rgba(228,180,100,0.34) 0%, rgba(56,211,153,0.12) 48%, transparent 74%)' }}
      />

      {/* Central Frosted Prism Stage */}
      <div className="relative z-10 flex max-w-xl flex-col items-center text-center">
        {/* Geometric Obsidian-Gold Prism Emblem */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.72, rotate: -10 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="eos-glass-elevated mb-7 flex h-20 w-20 items-center justify-center rounded-3xl border border-[#E4B464]/35"
        >
          <svg
            width="42"
            height="42"
            viewBox="0 0 42 42"
            fill="none"
            aria-hidden="true"
          >
            <motion.path
              d="M21 4L36 12.5V29.5L21 38L6 29.5V12.5L21 4Z"
              stroke="#E4B464"
              strokeWidth="1.75"
              strokeLinejoin="round"
              initial={shouldReduceMotion ? false : { pathLength: 0, opacity: 0.4 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            />
            <motion.path
              d="M21 4V21M21 21L36 12.5M21 21L6 12.5M21 21V38"
              stroke="#38D399"
              strokeWidth="1.4"
              strokeLinecap="round"
              initial={shouldReduceMotion ? false : { pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 0.85 }}
              transition={{ duration: 0.85, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
            />
          </svg>
        </motion.div>

        {/* Staggered Brand Wordmark Reveal */}
        <div className="overflow-hidden">
          <motion.h1
            initial={shouldReduceMotion ? false : { y: '100%', opacity: 0 }}
            animate={{ y: '0%', opacity: 1 }}
            transition={{ duration: 0.62, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="font-display text-4xl font-bold tracking-tight text-[#F6F3EC] sm:text-5xl"
          >
            Everyday<span className="text-[#E4B464]">OS</span>
          </motion.h1>
        </div>

        {/* Tagline Reveal */}
        <motion.p
          initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.42, ease: [0.16, 1, 0.3, 1] }}
          className="mt-3 text-sm font-medium tracking-wide text-[#9AA5A0] sm:text-base"
        >
          Your Entire Life. One Intelligent Platform.
        </motion.p>

        {/* Luminous Horizon Progress Bar */}
        <div className="mt-8 w-56 overflow-hidden rounded-full bg-white/10 h-[2px]">
          <motion.div
            initial={shouldReduceMotion ? { scaleX: 1 } : { scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: shouldReduceMotion ? 0.3 : 1.75, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
            className="h-full origin-left bg-gradient-to-r from-[#E4B464] via-[#38D399] to-[#E4B464]"
          />
        </div>

        {/* Immediate Enter / Skip Trigger */}
        <motion.button
          type="button"
          onClick={onComplete}
          initial={shouldReduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, delay: 0.55 }}
          className="mt-7 inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-[#9AA5A0] hover:border-[#E4B464]/45 hover:text-[#F6F3EC] transition-colors"
        >
          Enter Platform
          <ArrowRight className="h-3.5 w-3.5 text-[#E4B464]" />
        </motion.button>
      </div>
    </motion.div>
  );
};
