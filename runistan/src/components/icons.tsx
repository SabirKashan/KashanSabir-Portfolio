import type { ReactNode } from "react";

/** Line icons on a grid of 24. They always stand next to a word, so screen readers skip them. */
function Icon({ size = 24, children }: { size?: number; children: ReactNode }) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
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

export const ClubsIcon = () => (
  <Icon>
    <circle cx="8.5" cy="8" r="3" />
    <circle cx="16.5" cy="9" r="2.5" />
    <path d="M3 19a5.5 5.5 0 0 1 11 0M16.5 14.5A4.5 4.5 0 0 1 21 19" />
  </Icon>
);

/** A medal. */
export const ChallengeIcon = () => (
  <Icon>
    <path d="M8 3l4 6 4-6" />
    <circle cx="12" cy="15" r="6" />
    <path d="M12 12.5v5" />
  </Icon>
);

/** A winners' stand. */
export const LeagueIcon = () => (
  <Icon>
    <path d="M3 20v-6h6v6M9 20V8h6v12M15 20v-8h6v8M2 20h20" />
  </Icon>
);

export const MoonIcon = () => (
  <Icon>
    <path d="M19.5 14.5A8 8 0 1 1 10 4.2a6.5 6.5 0 0 0 9.5 10.3z" />
  </Icon>
);

export const SunIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
  </Icon>
);

const runDrawings = {
  road: <path d="M8 21 10.5 3M16 21 13.5 3M12 6v2M12 11.5v2.5M12 17.5V20" />,
  trail: <path d="M2.5 19 9 7l4 7 2.5-4 6 9zM7 10.8l2 1.7 1.7-1.7" />,
  track: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="6" />
      <rect x="6" y="9.5" width="12" height="5" rx="2.5" />
    </>
  ),
  hike: <path d="M4 20h5v-4h5v-4h5V8M17 21V3M17 3l-3 2.5" />,
  mixed: <path d="M2.5 14 7 7l3.5 5 2-3 4 5M3 18h18M3 21h18" />,
};

/** What kind of ground a run has. */
export const RunTypeIcon = ({ type }: { type: keyof typeof runDrawings }) => <Icon size={40}>{runDrawings[type]}</Icon>;

export const PencilIcon = () => (
  <Icon size={36}>
    <path d="M4 20l1-4.5L16.5 4a2 2 0 0 1 3 0l.5.5a2 2 0 0 1 0 3L8.5 19 4 20zM14.5 6l3.5 3.5" />
  </Icon>
);

/** The lanes of a running track, behind the title of a page. */
export function Lanes() {
  return (
    <svg aria-hidden className="lanes" viewBox="0 0 400 300" preserveAspectRatio="xMaxYMid slice" fill="none" stroke="var(--color-lane)" strokeWidth="3">
      {[90, 124, 158, 192, 226, 260, 294, 328].map((radius) => (
        <circle key={radius} cx="420" cy="290" r={radius} />
      ))}
    </svg>
  );
}

/** The ridge of the Margalla hills, between the page and its navy foot. */
export function Ridge() {
  return (
    <svg aria-hidden viewBox="0 0 1200 90" preserveAspectRatio="none" className="block h-14 w-full md:h-20">
      <path fill="var(--color-line)" d="M0 90V52l90-22 70 18 110-34 95 30 85-20 130 26 100-38 120 34 90-16 110 24 90-30 110 26v40z" />
      <path fill="var(--color-ink)" d="M0 91V72l120-20 90 14 130-30 110 32 140-22 110 20 130-34 120 32 100-14 150 18v23z" />
    </svg>
  );
}

/** The first letters of the name of a club, as a badge. */
export function Crest({ name }: { name: string }) {
  const letters = name.split(/\s+/).map((word) => word[0]).join("").slice(0, 3).toUpperCase();
  return (
    <span aria-hidden lang="en" className="crest">
      {letters}
    </span>
  );
}
