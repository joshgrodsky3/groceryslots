"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

/** The panel's card look and entrance, for full pages. */
export function SpringIn({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion() === true;
  return (
    <motion.div
      animate={{ opacity: 1, y: 0 }}
      className="flex w-full flex-col items-center"
      initial={{ opacity: 0, y: reduce ? 0 : 48 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
    >
      {children}
    </motion.div>
  );
}
