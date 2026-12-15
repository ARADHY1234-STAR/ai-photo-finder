import type { Transition, Variants } from "motion/react";

export const ease: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.5,
      ease,
    },
  },
};

export const stagger: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.06,
    },
  },
};

export const spring: Transition = {
  type: "spring",
  stiffness: 400,
  damping: 30,
};

export const viewportOnce = {
  once: true,
  amount: 0.15,
} as const;
