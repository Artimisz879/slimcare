/**
 * Decorative botanical sprig for the patient portal (headers, empty states,
 * celebrations only — never behind clinical content). Original line art; no
 * third-party asset is copied. Purely ornamental, so it is hidden from
 * assistive tech and never carries meaning.
 */
export function PortalSprig({
  className = "",
  bloom = true,
}: {
  className?: string;
  bloom?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 140 140"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={`portal-motif ${className}`}
    >
      <g
        className="portal-bloom"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* stem */}
        <path d="M64 134c-3-27 3-47 15-61 9-11 15-25 13-38" />
        {/* leaf pairs branching off the stem */}
        <path d="M68 104c-11-3-19-11-22-23 12 1 21 6 26 16" />
        <path d="M76 84c10-5 16-15 16-28-12 4-19 12-21 23" />
        <path d="M84 62c-9-7-13-17-12-29 11 5 17 13 17 24" />
        <path d="M86 114c9-4 18-2 26 5-9 7-18 8-26 4" />
      </g>

      {bloom ? (
        <g fill="currentColor" opacity="0.5">
          {/* five-petal bloom at the tip */}
          <g transform="translate(93 25)">
            <ellipse cx="0" cy="-7.5" rx="3.6" ry="6.4" transform="rotate(0)" />
            <ellipse
              cx="0"
              cy="-7.5"
              rx="3.6"
              ry="6.4"
              transform="rotate(72)"
            />
            <ellipse
              cx="0"
              cy="-7.5"
              rx="3.6"
              ry="6.4"
              transform="rotate(144)"
            />
            <ellipse
              cx="0"
              cy="-7.5"
              rx="3.6"
              ry="6.4"
              transform="rotate(216)"
            />
            <ellipse
              cx="0"
              cy="-7.5"
              rx="3.6"
              ry="6.4"
              transform="rotate(288)"
            />
            <circle cx="0" cy="0" r="2.2" opacity="0.85" />
          </g>
        </g>
      ) : null}
    </svg>
  );
}
