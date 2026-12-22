"use client";

import { useEffect, useState } from "react";
import type { Round, Vote } from "@/lib/spin/round";
import { BUTTON_NAMES } from "@/lib/spin/types";
import { BUTTER, ENAMEL, TEXT_LINK } from "@/lib/ui";

const LABEL: Record<Vote, string> = { keep: "Keep", reroll: "Re-roll" };

/** How the spin was settled. */
export function keptMessage(
  round: Round,
  me: string,
  partner: { id: string; name: string } | null,
): string {
  if (round.respins_left === 0)
    return "Final roll. This is what you're cooking.";
  const mine = round.votes[me];
  const theirs = partner ? round.votes[partner.id] : undefined;
  return mine && theirs && partner
    ? `Keeping it. You: ${LABEL[mine]}, ${partner.name}: ${LABEL[theirs]}`
    : "Keeping it. This is what you're cooking.";
}

/** Keep or re-roll, then the outcome, for a shared kitchen. */
export function RoundVote({
  round,
  voting,
  me,
  partner,
  partnerHere,
  onVote,
  onNewRound,
}: {
  round: Round;
  voting: boolean;
  me: string;
  partner: { id: string; name: string } | null;
  partnerHere: boolean;
  onVote: (vote: Vote) => void;
  onNewRound: () => void;
}) {
  // Clearing a round takes two taps.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(timer);
  }, [armed]);
  const mine = round.votes[me];
  const theirs = partner ? round.votes[partner.id] : undefined;
  // Both asked to re-roll but it didn't happen (a dropped request): let either retry.
  const stuck = mine === "reroll" && (!partner || theirs === "reroll");

  let message: string;
  if (!voting) {
    message = keptMessage(round, me, partner);
  } else if (stuck) {
    message = "The re-roll didn't go through. Tap Re-roll again.";
  } else if (mine) {
    message = `You voted ${LABEL[mine]}. Waiting for ${partner?.name ?? "your partner"}.`;
  } else if (theirs) {
    message = `${partner?.name} has voted. Lock if you want to, then vote.`;
  } else {
    message = "Lock if you want to, then vote.";
  }

  return (
    // Stays at the bottom of the screen, so voting never needs a scroll.
    <div className="sticky bottom-0 z-10 flex w-full max-w-md flex-col items-center gap-2 bg-cobalt px-2 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <p
        aria-live="polite"
        className="flex min-h-5 items-center text-center text-base"
      >
        {message}
      </p>
      {voting ? (
        <div className="flex w-full gap-3">
          {(["keep", "reroll"] as const).map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={mine === choice}
              disabled={!!mine && !(stuck && choice === "reroll")}
              onClick={() => onVote(choice)}
              className={`${mine === choice ? `${BUTTER} disabled:opacity-100` : ENAMEL} flex-1`}
            >
              {LABEL[choice]}
            </button>
          ))}
        </div>
      ) : null}
      {/* While your partner is around, scrapping a round would skip their vote. */}
      {!voting || !partnerHere ? (
        <button
          type="button"
          onClick={() => (armed ? onNewRound() : setArmed(true))}
          className={voting ? TEXT_LINK : `${BUTTER} w-full`}
        >
          {armed
            ? partner
              ? "Tap again to clear it for both"
              : "Tap again to clear"
            : BUTTON_NAMES.newRound}
        </button>
      ) : null}
    </div>
  );
}
