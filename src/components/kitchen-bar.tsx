"use client";

import type { Cook } from "@/components/versus-card";
import { NO_AVATAR } from "@/lib/kitchen/avatar";

export type KitchenView = {
  name: string;
  you: Cook;
  partner: Cook | null;
  /** The partner has the app open right now. */
  partnerHere: boolean;
};

function CookChip({ cook, note }: { cook: Cook; note: string }) {
  return (
    <span className="flex min-w-0 flex-1 items-center justify-center gap-2">
      <span aria-hidden="true" className="text-3xl leading-none">
        {cook.avatar ?? NO_AVATAR}
      </span>
      <span className="flex min-w-0 flex-col text-left">
        <span className="truncate text-sm font-semibold">{cook.name}</span>
        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
          {note}
        </span>
      </span>
    </span>
  );
}

/** Always on screen in a kitchen: which one, who's in it and what just happened. */
export function KitchenBar({
  kitchen,
  activity,
}: {
  kitchen: KitchenView;
  activity: string;
}) {
  const { name, you, partner, partnerHere } = kitchen;
  return (
    <div className="flex w-full max-w-md flex-col gap-2">
      <button
        className="flex w-full flex-col gap-2 rounded-2xl border border-amber-400/80 p-3 shadow-[0_0_24px_-10px] shadow-amber-400/70 focus-visible:outline-2 focus-visible:outline-amber-500"
        // The kitchen panel follows this query parameter.
        onClick={() => window.history.replaceState(null, "", "?kitchen=open")}
        type="button"
      >
        <span className="text-xs font-semibold uppercase tracking-widest text-amber-600 dark:text-amber-400">
          Kitchen: {name}
        </span>
        <span className="flex w-full items-center gap-2">
          <CookChip cook={you} note="you" />
          <span aria-hidden="true" className="font-black italic text-amber-500">
            VS
          </span>
          {partner ? (
            <CookChip
              cook={partner}
              note={partnerHere ? "🟢 here now" : "⚪ not here"}
            />
          ) : (
            <span className="flex-1 text-sm font-semibold">+ Invite</span>
          )}
        </span>
      </button>
      <p aria-live="polite" className="min-h-6 text-sm font-medium">
        {activity}
      </p>
    </div>
  );
}
