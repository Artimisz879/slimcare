import type { CSSProperties } from "react";

interface BloomProps {
  className?: string;
  style?: CSSProperties;
}

/**
 * The SlimCare bloom — five petals with a separate centre dot, the same geometry
 * as the app icon (`public/icons`). One component so the staff shell, the platform
 * shell, the auth screens and the patient rail can never drift apart.
 */
export function Bloom({ className, style }: BloomProps) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} style={style}>
      <g fill="currentColor">
        {[0, 72, 144, 216, 288].map((angle) => (
          <ellipse
            key={angle}
            cx="12"
            cy="6.2"
            rx="2.3"
            ry="3.3"
            transform={`rotate(${angle} 12 12)`}
          />
        ))}
      </g>
      <circle cx="12" cy="12" r="1.5" fill="currentColor" />
    </svg>
  );
}
