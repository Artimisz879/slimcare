import Link from "next/link";
import { Bloom } from "@/components/brand/bloom";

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
        <Bloom className="h-5 w-5" />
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
