"use client";

import { useEffect, useState } from "react";
import { timeLeft } from "@/lib/kitchen/cookoff";

export function CookTimer({
  startedAt,
  minutes,
}: {
  startedAt: string;
  minutes: number;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, []);
  const left = timeLeft(startedAt, minutes, now);
  return (
    <p className="text-8xl font-bold leading-none text-butter" role="timer">
      {left ?? <span className="text-5xl">Time's up!</span>}
    </p>
  );
}
