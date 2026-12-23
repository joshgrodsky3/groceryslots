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
import { CloseIcon } from "@/components/icons";
import { SoundToggle } from "@/components/sound-toggle";

/** Lets the panel body know whether it is on screen. */
export const SheetOpenContext = createContext(false);

const TRIGGER =
  "inline-flex min-h-11 items-center rounded-full border-2 border-mist/60 px-6 text-base font-semibold group-has-[[data-kitchen]]/main:hidden max-[359px]:group-has-[[data-with-lever]]/main:-translate-x-[22px]";

export function setOpen(open: boolean) {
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
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none flex-col justify-end bg-transparent p-0 text-navy backdrop:bg-transparent open:flex"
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
          className="absolute inset-0 bg-navy/70"
          data-testid="kitchen-backdrop"
          initial={{ opacity: 0 }}
          onClick={close}
        />
        <motion.div
          animate={{ y: open ? 0 : "100%" }}
          className="on-enamel relative mx-auto max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border-x-8 border-t-8 border-navy bg-enamel px-4 pt-3 pb-[calc(2rem+env(safe-area-inset-bottom))]"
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
          {/* Close comes first in the markup, so opening the panel lands on it. */}
          <div className="mb-4 flex flex-row-reverse items-center justify-between">
            <button
              aria-label="Close"
              className="flex size-11 items-center justify-center rounded-full border-2 border-navy"
              onClick={close}
              type="button"
            >
              <CloseIcon />
            </button>
            <h2 className="text-lg font-bold">Your kitchen</h2>
            <SoundToggle />
          </div>
          <div className="flex flex-col items-center gap-4 text-center">
            <SheetOpenContext value={open}>{children}</SheetOpenContext>
          </div>
        </motion.div>
      </dialog>
    </>
  );
}
