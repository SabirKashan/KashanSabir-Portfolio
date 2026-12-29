/** Drawings for a page that has something to explain. They stand next to words, so screen readers skip them. */

export function MedalArt({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 200 220" className={className}>
      <path d="M52 0h36l24 92H76z" fill="var(--color-near)" />
      <path d="M148 0h-36L88 92h36z" fill="var(--color-good)" />
      <circle cx="100" cy="146" r="68" fill="var(--color-main)" />
      <circle cx="100" cy="146" r="54" fill="none" stroke="var(--color-ink)" strokeWidth="4" strokeDasharray="3 9" strokeLinecap="round" />
      <path d="M62 168l26-44 17 25 9-14 24 33z" fill="var(--color-ink)" />
      <circle cx="122" cy="118" r="7" fill="var(--color-ink)" />
    </svg>
  );
}

/** A winners' stand for a team of four. */
export function TeamArt({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 240 200" className={className}>
      {[[8, 74], [66, 112], [124, 92], [182, 56]].map(([x, height], i) => (
        <g key={x}>
          <rect x={x} y={200 - height} width="50" height={height} rx="4" fill={i === 1 ? "var(--color-main)" : "var(--color-near)"} />
          <circle cx={x + 25} cy={200 - height - 46} r="11" fill="var(--color-mist)" />
          <path d={`M${x + 8} ${200 - height - 6}v-8a17 17 0 0 1 34 0v8z`} fill="var(--color-mist)" />
        </g>
      ))}
    </svg>
  );
}

/** A phone with the QR code of a club run. It is only a drawing and opens nothing. */
export function PhoneArt({ className = "" }: { className?: string }) {
  const dots = [[4, 0], [6, 1], [4, 2], [5, 3], [0, 4], [2, 4], [4, 4], [6, 4], [8, 4], [1, 5], [5, 5], [7, 5], [4, 6], [6, 6], [8, 6], [5, 7], [7, 8], [4, 8]];
  return (
    <svg aria-hidden viewBox="0 0 160 220" className={className}>
      <rect x="22" y="4" width="116" height="212" rx="18" fill="var(--color-card)" />
      <path d="M22 50V22A18 18 0 0 1 40 4h80a18 18 0 0 1 18 18v28z" fill="var(--color-main)" />
      <path d="M46 28h68" stroke="var(--color-ink)" strokeWidth="8" strokeLinecap="round" />
      <g transform="translate(40 72) scale(8.9)" fill="var(--color-ink)">
        {[[0, 0], [6, 0], [0, 6]].map(([x, y]) => (
          <path key={`${x}${y}`} fillRule="evenodd" d={`M${x} ${y}h3v3h-3zM${x + 0.7} ${y + 0.7}v1.6h1.6v-1.6z`} />
        ))}
        {dots.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />
        ))}
      </g>
      <path d="M52 176h56M64 192h32" stroke="var(--color-line)" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}

/** A bib with a finish time that nobody ran. */
export function BibArt({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 240 180" className={className}>
      <rect x="6" y="6" width="228" height="168" rx="14" fill="var(--color-card)" />
      <path d="M6 48V20A14 14 0 0 1 20 6h200a14 14 0 0 1 14 14v28z" fill="var(--color-main)" />
      {[24, 216].flatMap((x) => [24, 156].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="6" fill="var(--color-ink)" />))}
      <path d="M60 27h120" stroke="var(--color-ink)" strokeWidth="9" strokeLinecap="round" />
      <path d="M94 72l34 28-34 28M124 72l34 28-34 28" fill="none" stroke="var(--color-ink)" strokeWidth="15" />
      <path d="M44 146h152" stroke="var(--color-line)" strokeWidth="3" strokeDasharray="8 6" />
    </svg>
  );
}
