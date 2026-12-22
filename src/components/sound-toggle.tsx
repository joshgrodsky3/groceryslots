"use client";

import { useEffect, useState } from "react";
import { SoundIcon } from "@/components/icons";
import { createFeedback } from "@/lib/spin/feedback";
import { BUTTON_NAMES } from "@/lib/spin/types";

export function SoundToggle() {
  const [feedback] = useState(createFeedback);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    setMuted(feedback.isMuted());
  }, [feedback]);
  const label = muted ? BUTTON_NAMES.unmute : BUTTON_NAMES.mute;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="flex size-11 items-center justify-center rounded-full border-2 border-navy"
      onClick={() => {
        feedback.setMuted(!muted);
        setMuted(!muted);
      }}
    >
      <SoundIcon muted={muted} />
    </button>
  );
}
