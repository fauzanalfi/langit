const NAIVE_LOCAL_PATTERN = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?$/;

/**
 * Format a BMKG `local_datetime` string using its literal wall-clock date/time
 * when it has no timezone offset, preventing browser-timezone shifts.
 */
export function formatBmkgLocalDatetime(
  localDatetime: string,
  options: Intl.DateTimeFormatOptions,
  fallbackTimeZone = "Asia/Jakarta",
): string {
  const trimmed = localDatetime.trim();
  if (!trimmed) return localDatetime;

  if (NAIVE_LOCAL_PATTERN.test(trimmed)) {
    const date = new Date(`${trimmed.replace(" ", "T")}Z`);
    if (Number.isNaN(date.getTime())) return localDatetime;
    return new Intl.DateTimeFormat("id-ID", {
      ...options,
      timeZone: "UTC",
    }).format(date);
  }

  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return localDatetime;
  return new Intl.DateTimeFormat("id-ID", {
    ...options,
    timeZone: fallbackTimeZone,
  }).format(date);
}
