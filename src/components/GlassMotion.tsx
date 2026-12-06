import React from 'react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';
import { obsidianBackdrop } from '../lib/assets';

export const ScrollProgressBar: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { scrollYProgress } = useScroll();
  const shouldReduceMotion = useReducedMotion();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  if (shouldReduceMotion) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className={`origin-left h-[2px] bg-gradient-to-r from-[#E4B464] via-[#38D399] to-[#E4B464] ${className}`}
    />
  );
};

interface GlassRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  yOffset?: number;
}

export const GlassReveal: React.FC<GlassRevealProps> = ({
  children,
  className = '',
  delay = 0,
  yOffset = 18,
}) => {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: yOffset }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08 }}
      transition={{
        duration: 0.36,
        delay,
        ease: [0.16, 1, 0.3, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export const GlassViewTransition: React.FC<{
  children: React.ReactNode;
  viewKey: string;
  className?: string;
}> = ({ children, viewKey, className = '' }) => {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      key={viewKey}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export const AmbientGlassCanvas: React.FC<{ parallax?: boolean }> = ({ parallax = true }) => {
  const { scrollY } = useScroll();
  const shouldReduceMotion = useReducedMotion();
  const imageY = useTransform(scrollY, [0, 1400], [0, parallax && !shouldReduceMotion ? -90 : 0]);
  const imageScale = useTransform(scrollY, [0, 1400], [1.04, parallax && !shouldReduceMotion ? 1.12 : 1.04]);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#070908]">
      <motion.div
        style={{ y: imageY, scale: imageScale }}
        className="absolute inset-0 will-change-transform"
      >
        <img
          src={obsidianBackdrop}
          alt=""
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-52"
        />
      </motion.div>

      {/* Atmospheric Obsidian Gold & Emerald frosted depth orbs */}
      <div
        className="eos-ambient-orb absolute -top-28 -left-24 h-[460px] w-[460px] rounded-full opacity-35 blur-[110px]"
        style={{ background: 'radial-gradient(circle, rgba(228,180,100,0.34) 0%, rgba(228,180,100,0) 72%)' }}
      />
      <div
        className="eos-ambient-orb absolute top-[35%] -right-24 h-[420px] w-[420px] rounded-full opacity-28 blur-[120px]"
        style={{
          animationDelay: '-7s',
          background: 'radial-gradient(circle, rgba(56,211,153,0.26) 0%, rgba(56,211,153,0) 72%)',
        }}
      />

      {/* Contrast scrim ensuring crisp readability across all frosted surfaces */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#070908]/80 via-[#070908]/68 to-[#070908]/92" />
    </div>
  );
};
