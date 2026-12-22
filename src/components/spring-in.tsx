"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

/** The panel's card look and entrance, for full pages. */
export function SpringIn({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion() === true;
  return (
    <motion.div
      animate={{ opacity: 1, y: 0 }}
      className="flex w-full flex-col items-center rounded-3xl border border-amber-400/80 bg-white px-4 py-6 shadow-[0_0_40px_-8px] shadow-amber-400/50 dark:bg-zinc-950"
      initial={{ opacity: 0, y: reduce ? 0 : 48 }}
      transition={{ type: "spring", stiffness: 300, damping: 20 }}
    >
      {children}
    </motion.div>
  );
}
