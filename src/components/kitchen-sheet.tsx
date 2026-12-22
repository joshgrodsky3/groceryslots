"use client";

import { motion, useReducedMotion } from "motion/react";
import { useSearchParams } from "next/navigation";
import {
  createContext,
  type ReactNode,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";

/** Lets the panel body know whether it is on screen. */
export const SheetOpenContext = createContext(false);

const TRIGGER =
  "inline-flex min-h-11 items-center rounded-full border border-amber-400 px-6 text-sm font-semibold shadow-[0_0_18px_-4px] shadow-amber-400/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500";

function setOpen(open: boolean) {
  // Next keeps useSearchParams in sync with the native history API.
  window.history.replaceState(null, "", open ? "?kitchen=open" : "/");
}

export function KitchenSheet({ children }: { children: ReactNode }) {
  // useSearchParams needs a boundary to prerender the page.
  return (
    <Suspense
      fallback={
        <button className={TRIGGER} disabled type="button">
          Your kitchen
        </button>
      }
    >
      <Sheet>{children}</Sheet>
    </Suspense>
  );
}

function Sheet({ children }: { children: ReactNode }) {
  const open = useSearchParams().get("kitchen") === "open";
  const reduce = useReducedMotion() === true;
  const dialog = useRef<HTMLDialogElement>(null);
  const openRef = useRef(open);

  useEffect(() => {
    openRef.current = open;
    // Closing waits for the slide-down (onAnimationComplete below).
    if (open && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  // Next hides, rather than unmounts, a page you leave: drop the modal then.
  useLayoutEffect(() => {
    const node = dialog.current;
    return () => node?.close();
  }, []);

  const close = () => setOpen(false);

  return (
    <>
      <button
        aria-haspopup="dialog"
        className={TRIGGER}
        onClick={() => setOpen(true)}
        type="button"
      >
        Your kitchen
      </button>
      <dialog
        aria-label="Your kitchen"
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none flex-col justify-end bg-transparent p-0 text-zinc-950 backdrop:bg-transparent open:flex dark:text-zinc-50"
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onClose={() => {
          // The browser can close a dialog on its own (a repeated Escape).
          if (openRef.current && !dialog.current?.open) close();
        }}
        ref={dialog}
      >
        <motion.div
          animate={{ opacity: open ? 1 : 0 }}
          aria-hidden="true"
          className="absolute inset-0 bg-black/60"
          data-testid="kitchen-backdrop"
          initial={{ opacity: 0 }}
          onClick={close}
        />
        <motion.div
          animate={{ y: open ? 0 : "100%" }}
          className="relative mx-auto max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border-x border-t border-amber-400/80 bg-zinc-50 px-4 pt-3 pb-[calc(2rem+env(safe-area-inset-bottom))] shadow-[0_-8px_40px_-8px] shadow-amber-400/50 dark:bg-zinc-950"
          initial={{ y: "100%" }}
          onAnimationComplete={() => {
            if (!openRef.current) dialog.current?.close();
          }}
          transition={
            reduce
              ? { duration: 0 }
              : { type: "spring", stiffness: 340, damping: 30 }
          }
        >
          <div className="mb-4 flex items-center justify-between">
            <span aria-hidden="true" className="w-11" />
            <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-600 dark:text-amber-400">
              Your kitchen
            </h2>
            <button
              aria-label="Close"
              className="size-11 rounded-full border border-zinc-300 text-lg focus-visible:outline-2 focus-visible:outline-amber-500 dark:border-zinc-700"
              onClick={close}
              type="button"
            >
              ✕
            </button>
          </div>
          <div className="flex flex-col items-center gap-4 text-center">
            <SheetOpenContext value={open}>{children}</SheetOpenContext>
          </div>
        </motion.div>
      </dialog>
    </>
  );
}
