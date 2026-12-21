import type { Transition, Variants } from 'motion/react';

export const EDITORIAL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const editorialTransition: Transition = {
  duration: 0.48,
  ease: EDITORIAL_EASE,
};

export const snappyTransition: Transition = {
  duration: 0.22,
  ease: EDITORIAL_EASE,
};

/**
 * Simple opacity fade-in.
 */
export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: editorialTransition,
  },
};

/**
 * Editorial upward reveal from subtle displacement.
 */
export const revealUp: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: editorialTransition,
  },
};

/**
 * Staggered container for sequential children entrance.
 */
export const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.04,
    },
  },
};

/**
 * Child item used inside staggerContainer.
 */
export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: editorialTransition,
  },
};

/**
 * Subtle editorial tilt for stickers and paper stamps.
 */
export function subtleRotation(restingDeg = -3): Variants {
  return {
    rest: { rotate: restingDeg, scale: 1 },
    hover: {
      rotate: restingDeg + (restingDeg < 0 ? 2 : -2),
      scale: 1.03,
      transition: snappyTransition,
    },
  };
}

/**
 * Tactile button hover/press micro-interaction.
 */
export const buttonHover = {
  whileHover: { y: -1.5, transition: snappyTransition },
  whileTap: { y: 0, scale: 0.985, transition: { duration: 0.1 } },
};

/**
 * Gentle paper-card lift on hover for interactive ticket stubs.
 */
export const ticketLift = {
  whileHover: {
    y: -4,
    transition: { duration: 0.24, ease: EDITORIAL_EASE },
  },
};
