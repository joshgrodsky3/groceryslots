"use client";

import { motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { use, useEffect, useState, useTransition } from "react";
import { setAvatar } from "@/app/actions/kitchen";
import { AvatarPicker } from "@/components/avatar-picker";
import { SheetOpenContext } from "@/components/kitchen-sheet";
import { NO_AVATAR } from "@/lib/kitchen/avatar";

export type Cook = { id: string; name: string; avatar: string | null };

const MESSAGE = "Cook against me in Grocery Slots:";
/** How often an open panel checks whether the partner has arrived. */
const POLL_MS = 4000;

/** A reel window: amber frame, soft glow. */
const WINDOW =
  "flex h-40 w-full min-w-0 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-amber-400 bg-white px-2 shadow-[0_0_24px_-6px,inset_0_10px_18px_-14px_rgb(0_0_0/0.5),inset_0_-10px_18px_-14px_rgb(0_0_0/0.5)] shadow-amber-400/70 dark:bg-zinc-900";

export function VersusCard({
  kitchenId,
  kitchenName,
  inviteCode,
  you,
  partner,
}: {
  kitchenId: string;
  kitchenName: string;
  inviteCode: string;
  you: Cook;
  partner: Cook | null;
}) {
  const open = use(SheetOpenContext);
  const router = useRouter();
  const [picking, setPicking] = useState(false);
  const [status, setStatus] = useState("");
  const [saving, startSaving] = useTransition();
  const waiting = partner === null;

  useEffect(() => {
    if (!open || !waiting) return;
    const check = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    check();
    const timer = window.setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [open, waiting, router]);

  /** Opens the share sheet (iMessage on iPhone), or copies the link elsewhere. */
  async function invite() {
    const url = `${window.location.origin}/join/${inviteCode}`;
    try {
      if (navigator.share) {
        await navigator.share({ text: MESSAGE, url });
      } else {
        await navigator.clipboard.writeText(url);
        setStatus("Invite link copied.");
      }
    } catch (error) {
      // Closing the share sheet rejects with AbortError; that is not a failure.
      if (error instanceof Error && error.name === "AbortError") return;
      setStatus(`Copy this link: ${url}`);
    }
  }

  function pick(avatar: string) {
    startSaving(async () => {
      const result = await setAvatar(avatar);
      setStatus(result.error ?? "");
      if (!result.error) setPicking(false);
    });
  }

  return (
    <>
      <h3 className="text-2xl font-semibold break-words">{kitchenName}</h3>
      <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className={WINDOW}>
          <button
            aria-expanded={picking}
            aria-label="Change your avatar"
            className="rounded-full text-6xl leading-none focus-visible:outline-2 focus-visible:outline-amber-500"
            onClick={() => setPicking((value) => !value)}
            type="button"
          >
            {you.avatar ?? NO_AVATAR}
          </button>
          <CookName name={you.name} note="you · tap to change" />
        </div>

        <span className="text-xl font-black text-amber-500 italic drop-shadow-[0_0_8px_rgb(251_191_36/0.8)]">
          VS
        </span>

        {partner ? (
          <PartnerSlot
            key={partner.id}
            open={open}
            partner={partner}
            seenKey={`grocery-slots:met:${kitchenId}:${partner.id}`}
          />
        ) : (
          <button
            aria-label="Invite your partner"
            className={`${WINDOW} border-dashed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500`}
            onClick={invite}
            type="button"
          >
            <span
              aria-hidden="true"
              className="text-6xl font-light leading-none text-amber-500"
            >
              +
            </span>
            <span className="text-sm font-semibold">Invite</span>
          </button>
        )}
      </div>

      {picking ? (
        <AvatarPicker disabled={saving} onPick={pick} value={you.avatar} />
      ) : null}
      <p aria-live="polite" className="min-h-5 text-sm break-all">
        {status}
      </p>
    </>
  );
}

function CookName({ name, note }: { name: string; note?: string }) {
  return (
    <span className="flex w-full flex-col">
      <span className="truncate font-semibold">{name}</span>
      {note ? (
        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
          {note}
        </span>
      ) : null}
    </span>
  );
}

/** Pops in the first time you see this partner. */
function PartnerSlot({
  partner,
  open,
  seenKey,
}: {
  partner: Cook;
  open: boolean;
  seenKey: string;
}) {
  const reduce = useReducedMotion() === true;
  const [pop, setPop] = useState(false);

  useEffect(() => {
    if (!open) return;
    try {
      if (window.localStorage.getItem(seenKey)) return;
      window.localStorage.setItem(seenKey, "1");
    } catch {
      // Storage can be blocked; popping again is harmless.
    }
    setPop(true);
  }, [open, seenKey]);

  return (
    <motion.div
      animate={pop && !reduce ? { scale: [0.3, 1.18, 0.94, 1] } : { scale: 1 }}
      className={WINDOW}
      data-popped={pop || undefined}
      transition={{ duration: 0.6, delay: 0.25 }}
    >
      <span aria-hidden="true" className="text-6xl leading-none">
        {partner.avatar ?? NO_AVATAR}
      </span>
      <CookName name={partner.name} />
    </motion.div>
  );
}
