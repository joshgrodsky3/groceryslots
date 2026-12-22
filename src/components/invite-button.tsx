"use client";

import { useState } from "react";

const MESSAGE = "Cook against me in Grocery Slots:";

/** Opens the share sheet (iMessage on iPhone), or copies the link elsewhere. */
export function InviteButton({ code }: { code: string }) {
  const [status, setStatus] = useState("");

  async function invite() {
    const url = `${window.location.origin}/join/${code}`;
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

  return (
    <div className="flex w-full max-w-xs flex-col items-center gap-2">
      <button
        className="h-12 w-full rounded-full bg-zinc-950 font-semibold text-white dark:bg-zinc-50 dark:text-zinc-950"
        onClick={invite}
        type="button"
      >
        Invite
      </button>
      <p aria-live="polite" className="break-all text-sm">
        {status}
      </p>
    </div>
  );
}
