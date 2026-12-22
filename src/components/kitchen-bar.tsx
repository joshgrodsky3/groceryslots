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

/** Which kitchen you're in; opens the panel. Your partner only shows if away. */
export function KitchenBar({ kitchen }: { kitchen: KitchenView }) {
  const { name, partner, partnerHere } = kitchen;
  const who = !partner
    ? "Invite your partner"
    : `${partner.name} is ${partnerHere ? "here" : "away"}`;
  return (
    // The page tightens its header when this is on screen.
    <button
      data-kitchen
      aria-label={`Kitchen ${name}. ${who}`}
      className="ml-auto flex min-h-11 min-w-0 items-center gap-2 rounded-full bg-navy px-4 text-base font-bold"
      // The kitchen panel follows this query parameter.
      onClick={() => window.history.replaceState(null, "", "?kitchen=open")}
      type="button"
    >
      <span className="truncate">{name}</span>
      {partner ? (
        <>
          <span
            aria-hidden="true"
            className={partnerHere ? "" : "opacity-40 grayscale"}
          >
            {partner.avatar ?? NO_AVATAR}
          </span>
          {partnerHere ? null : (
            <span className="text-sm font-medium text-mist">away</span>
          )}
        </>
      ) : (
        <span className="text-sm text-butter">Invite</span>
      )}
    </button>
  );
}
