"use client";

import { useEffect, useState } from "react";

/** Asks for a new picture every ten seconds, so the code on the screen is never old. */
export function QrCode({ src, alt }: { src: string; alt: string }) {
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTurn((now) => now + 1), 10_000);
    return () => clearInterval(timer);
  }, []);
  // eslint-disable-next-line @next/next/no-img-element -- it changes all the time, so there is nothing to optimise
  return <img src={`${src}?n=${turn}`} alt={alt} width={400} height={400} className="panel mx-auto aspect-square w-full max-w-md" />;
}
