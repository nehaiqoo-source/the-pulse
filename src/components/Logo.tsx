/**
 * The site's logo mark: a circular badge with a literal heartbeat/ECG line (the
 * "pulse"), paired with a mono wordmark. One SVG so the icon and type lock up
 * together instead of sitting as separate elements. Colors use the live CSS
 * variables so it adapts with light/dark mode, not a static exported image.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 172 32"
      className={className}
      role="img"
      aria-label="The Pulse"
    >
      <circle cx="16" cy="16" r="16" fill="var(--accent)" />
      <circle cx="16" cy="16" r="16" fill="var(--accent)" className="logo-ping" />
      <path
        d="M4 16H10.5L13.5 6.5L19 25.5L22 16H28"
        fill="none"
        stroke="var(--bg)"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text
        x="40"
        y="23"
        fontFamily="var(--font-mono)"
        fontWeight="700"
        fontSize="20"
        letterSpacing="-0.5"
        fill="var(--text)"
      >
        the pulse
      </text>
    </svg>
  );
}
