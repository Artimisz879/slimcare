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
        <svg
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="h-5 w-5"
        >
          <path
            d="M4 13h3.2l1.8-5 2.6 9 1.9-5.5L15.3 16H20"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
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
