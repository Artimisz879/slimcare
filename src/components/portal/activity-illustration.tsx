import type { ActivityCategoryKey } from "@/modules/activities/catalog";

/**
 * Original inline line-art for the activity library (no third-party assets, no
 * image downloads). One motif per category keeps the bundle tiny and gives the
 * cards a calm, consistent look. Purely decorative → hidden from assistive tech.
 */
export function ActivityIllustration({
  category,
  className = "",
}: {
  category: ActivityCategoryKey;
  className?: string;
}) {
  const shared = {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <circle cx="60" cy="60" r="46" fill="currentColor" opacity="0.06" />
      <g {...shared}>
        {category === "WALKING" ? (
          <>
            <circle cx="60" cy="30" r="7" />
            <path d="M60 37v22" />
            <path d="M60 44l-11 10M60 44l11 9" />
            <path d="M60 59L50 78M60 59l12 17" />
            <path d="M34 92h52" strokeDasharray="2 6" />
            <path d="M88 40c4 6 3 12-2 16" opacity="0.6" />
          </>
        ) : null}

        {category === "STRETCHING" ? (
          <>
            <circle cx="58" cy="32" r="7" />
            <path d="M58 39v20" />
            <path d="M58 44c-7 2-11 7-12 14" />
            <path d="M58 44c8-4 15-9 19-15" />
            <path d="M58 59l-8 18M58 59l9 17" />
            <path d="M34 88c8-10 18-14 30-12" strokeDasharray="2 6" opacity="0.7" />
          </>
        ) : null}

        {category === "LOW_IMPACT" ? (
          <>
            <path d="M26 76c8-6 16-6 24 0s16 6 24 0 14-6 20-2" />
            <path d="M26 86c8-6 16-6 24 0s16 6 24 0 14-6 20-2" opacity="0.6" />
            <circle cx="58" cy="32" r="6.5" />
            <path d="M58 38v14" />
            <path d="M58 43l-13 8M58 43l13 7" />
            <path d="M58 52l-7 12M58 52l9 12" />
          </>
        ) : null}

        {category === "MOBILITY" ? (
          <>
            <circle cx="60" cy="34" r="7" />
            <path d="M60 41v18" />
            <path d="M60 47l-12 8M60 47l12 7" />
            <path d="M60 59l-9 16M60 59l10 15" />
            <path
              d="M40 36a26 26 0 0 1 42 8"
              opacity="0.65"
              strokeDasharray="3 5"
            />
            <path d="M82 38l2 8-8-1" opacity="0.65" />
          </>
        ) : null}

        {category === "HOME" ? (
          <>
            <path d="M38 66l22-18 22 18" />
            <path d="M44 64v24h32V64" />
            <path d="M56 88V74h10v14" />
            <path d="M90 46c-3 5-6 9-6 13a6 6 0 0 0 12 0c0-4-3-8-6-13z" opacity="0.7" />
          </>
        ) : null}
      </g>
    </svg>
  );
}
