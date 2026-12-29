import { skylineOf } from "@/lib/skylines";

/** The city of a race. On white it is a quiet watermark, on navy it stands on the ground. */
export function Skyline({ city, tone = "navy", className = "" }: { city: string; tone?: "navy" | "white"; className?: string }) {
  const { far, near, gap } = skylineOf(city);
  return (
    <svg aria-hidden viewBox="0 0 600 200" className={`pointer-events-none block ${className}`}>
      <path d={far} fill={tone === "navy" ? "var(--color-far)" : "var(--color-page)"} />
      <path d={near} fill={tone === "navy" ? "var(--color-near)" : "var(--color-pale)"} />
      <path d={gap} fill={tone === "navy" ? "var(--color-far)" : "var(--color-page)"} />
    </svg>
  );
}
