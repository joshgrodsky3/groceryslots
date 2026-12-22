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

/** A cook's enamel tile. */
const WINDOW =
  "flex h-40 w-full min-w-0 flex-col items-center justify-center gap-2 rounded-3xl border-4 border-navy bg-enamel px-2";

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
      <h3 className="text-2xl font-bold break-words">{kitchenName}</h3>
      <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className={WINDOW}>
          <button
            aria-expanded={picking}
            aria-label="Change your avatar"
            className="rounded-full text-6xl leading-none"
            onClick={() => setPicking((value) => !value)}
            type="button"
          >
            {you.avatar ?? NO_AVATAR}
          </button>
          <CookName name={you.name} note="you · tap to change" />
        </div>

        <span className="text-xl font-bold text-slate">VS</span>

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
            className={`${WINDOW} border-dashed`}
            onClick={invite}
            type="button"
          >
            <span
              aria-hidden="true"
              className="text-6xl font-normal leading-none text-cobalt"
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
      {note ? <span className="text-xs text-slate">{note}</span> : null}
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
