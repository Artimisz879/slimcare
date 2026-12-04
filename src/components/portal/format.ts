export function formatDate(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeZone: timezone,
  }).format(date);
}

export function formatDateTime(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  }).format(date);
}

export function formatTime(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: timezone,
  }).format(date);
}

export function formatNumber(value: number | null, suffix = ""): string {
  return value === null ? "—" : `${value}${suffix}`;
}

/** Greeting that follows the clinic's local clock, not the server's. */
export function greetingFor(date: Date, timezone: string): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hour12: false,
      timeZone: timezone,
    }).format(date),
  );
  if (hour < 12) {
    return "Good morning";
  }
  if (hour < 18) {
    return "Good afternoon";
  }
  return "Good evening";
}

export function optionsFor(raw: unknown): Array<{ value: string; label: string }> {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .map((item) => {
      if (item && typeof item === "object" && "value" in item && "label" in item) {
        return {
          value: String((item as { value: unknown }).value),
          label: String((item as { label: unknown }).label),
        };
      }
      return null;
    })
    .filter((item): item is { value: string; label: string } => item !== null);
}

export function formatAnswer(value: unknown, options: unknown): string {
  if (value === undefined || value === null || value === "") {
    return "Not answered";
  }
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  const lookup = optionsFor(options);
  if (Array.isArray(value)) {
    return (
      value
        .map(
          (item) =>
            lookup.find((option) => option.value === String(item))?.label ??
            String(item),
        )
        .join(", ") || "Not answered"
    );
  }
  return lookup.find((option) => option.value === String(value))?.label ?? String(value);
}
