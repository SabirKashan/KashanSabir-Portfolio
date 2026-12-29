"use client";

import { useEffect, useState } from "react";

const units = ["days", "hours", "minutes", "seconds"] as const;

/** Counts down to the start of race day. The server sends the first numbers, so nothing jumps. */
export function Countdown({ to, now, names }: { to: number; now: number; names: Record<(typeof units)[number], string> }) {
  const [at, setAt] = useState(now);
  useEffect(() => {
    // The page can be a few minutes old.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the server cannot know the time on the phone
    setAt(Date.now());
    const timer = setInterval(() => setAt(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const left = Math.max(0, Math.floor((to - at) / 1000));
  const values = { days: Math.floor(left / 86400), hours: Math.floor(left / 3600) % 24, minutes: Math.floor(left / 60) % 60, seconds: left % 60 };
  return (
    <div aria-hidden className="flex gap-2">
      {units.map((unit) => (
        <span key={unit} className="count">
          <span>{String(values[unit]).padStart(2, "0")}</span>
          <span className="text-sm text-mist">{names[unit]}</span>
        </span>
      ))}
    </div>
  );
}
