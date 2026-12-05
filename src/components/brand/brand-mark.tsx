import Link from "next/link";

interface BrandMarkProps {
  className?: string;
  showWordmark?: boolean;
  wordmarkClassName?: string;
}

/**
 * Small inline SVG mark so the app has a consistent identity without adding an
 * icon dependency in Phase 1.
 */
export function BrandMark({
  className = "",
  showWordmark = true,
  wordmarkClassName = "",
}: BrandMarkProps) {
  return (
    <Link
      href="/"
      className={`inline-flex items-center gap-2.5 rounded-lg focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:outline-none ${className}`}
      aria-label="SlimCare home"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
        {/* Five-petal bloom — the same mark as the app icon and the patient journal. */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="h-5 w-5"
        >
          <g fill="currentColor">
            <ellipse cx="12" cy="7.1" rx="2.5" ry="3.7" />
            <ellipse cx="12" cy="7.1" rx="2.5" ry="3.7" transform="rotate(72 12 12)" />
            <ellipse cx="12" cy="7.1" rx="2.5" ry="3.7" transform="rotate(144 12 12)" />
            <ellipse cx="12" cy="7.1" rx="2.5" ry="3.7" transform="rotate(216 12 12)" />
            <ellipse cx="12" cy="7.1" rx="2.5" ry="3.7" transform="rotate(288 12 12)" />
          </g>
          <circle cx="12" cy="12" r="1.9" fill="currentColor" fillOpacity="0.38" />
        </svg>
      </span>
      {showWordmark ? (
        <span
          className={`text-base font-semibold tracking-tight ${
            wordmarkClassName || "text-slate-900"
          }`}
        >
          SlimCare
        </span>
      ) : null}
    </Link>
  );
}
