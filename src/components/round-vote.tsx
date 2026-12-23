"use client";

import { useEffect, useState } from "react";
import type { Round, Vote } from "@/lib/spin/round";
import { BUTTON_NAMES } from "@/lib/spin/types";
import { BUTTER, TEXT_LINK } from "@/lib/ui";

const LABEL: Record<Vote, string> = { keep: "Keep", reroll: "Re-roll" };

/** How the spin was settled. */
export function keptMessage(
  round: Round,
  me: string,
  partner: { id: string; name: string } | null,
): string {
  if (round.respins_left === 0) return "Final roll";
  const mine = round.votes[me];
  const theirs = partner ? round.votes[partner.id] : undefined;
  if (!mine || !theirs) return "Keeping it";
  return mine === theirs ? "You both kept it" : "Split vote, keeping it";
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
  onSolo,
  className,
}: {
  round: Round;
  voting: boolean;
  me: string;
  partner: { id: string; name: string } | null;
  partnerHere: boolean;
  onVote: (vote: Vote) => void;
  onNewRound: () => void;
  onSolo: () => void;
  /** Width, to line the buttons up with the machine. */
  className: string;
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
    message = `Waiting for ${partner?.name ?? "your partner"}`;
  } else if (theirs) {
    message = `${partner?.name} voted`;
  } else {
    message = "";
  }

  // One filled button: Keep, until you have picked.
  const look = (choice: Vote) =>
    (mine ? mine === choice : choice === "keep")
      ? `${BUTTER} ${mine ? "disabled:opacity-100" : ""}`
      : `${TEXT_LINK} min-h-12 text-lg font-semibold text-enamel no-underline disabled:opacity-40`;

  return (
    // Stays at the bottom of the screen, so voting never needs a scroll.
    <div
      className={`sticky bottom-0 z-10 flex flex-col items-center gap-2 bg-cobalt pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] ${className}`}
    >
      <p aria-live="polite" className="min-h-6 text-center text-base">
        {message}
      </p>
      {voting ? (
        <div className="flex w-full flex-col gap-1">
          {(["keep", "reroll"] as const).map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={mine === choice}
              disabled={!!mine && !(stuck && choice === "reroll")}
              onClick={() => onVote(choice)}
              className={`${look(choice)} w-full`}
            >
              {LABEL[choice]}
            </button>
          ))}
        </div>
      ) : null}
      {/* While your partner is around, scrapping a round would skip their vote. */}
      {!voting || !partnerHere ? (
        <div className="flex w-full flex-wrap items-center justify-center">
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
          {/* Nobody to vote with, so offer a way to keep rolling. */}
          {partnerHere || armed ? null : (
            <button type="button" onClick={onSolo} className={TEXT_LINK}>
              Play solo
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
