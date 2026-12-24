import type { ReactNode } from "react";

/** Line icons on a grid of 24. They always stand next to a word, so screen readers skip them. */
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      {children}
    </svg>
  );
}

export const HomeIcon = () => (
  <Icon>
    <path d="M4 11 12 4l8 7v9h-5.5v-5h-5v5H4z" />
  </Icon>
);

/** A bib. */
export const RacesIcon = () => (
  <Icon>
    <rect x="3" y="4.5" width="18" height="15" rx="2" />
    <path d="M6.5 8h.01M17.5 8h.01M6.5 16h.01M17.5 16h.01M10.5 10l2-1.2V15.5" />
  </Icon>
);

/** A route from one point to another. */
export const RunsIcon = () => (
  <Icon>
    <circle cx="6" cy="18.5" r="2" />
    <circle cx="18" cy="5.5" r="2" />
    <path d="M8 18.5h7.5a3.25 3.25 0 0 0 0-6.5h-7a3.25 3.25 0 0 1 0-6.5H16" />
  </Icon>
);

/** A stopwatch. */
export const ResultsIcon = () => (
  <Icon>
    <circle cx="12" cy="13.5" r="7" />
    <path d="M9.5 3h5M12 3v3.5M12 10v3.5l2.25 1.5" />
  </Icon>
);

export const MeIcon = () => (
  <Icon>
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
  </Icon>
);
