// All times are shown in the event's IANA time zone, never the browser's.
// The interface language decides how dates are written, so the locale is set by
// the I18nProvider; English is the default for anything rendered outside it.
let currentLocale = "en-GB";

export function setTimeLocale(next: string) {
  currentLocale = next;
}

const cache = new Map<string, Intl.DateTimeFormat>();

function formatter(
  locale: string | undefined,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const key = JSON.stringify([locale, options]);
  let result = cache.get(key);
  if (!result) {
    result = new Intl.DateTimeFormat(locale, options);
    cache.set(key, result);
  }
  return result;
}

function parts(value: string | Date, timeZone: string) {
  const result: Record<string, string> = {};
  formatter("en-US", {
    timeZone,
    calendar: "gregory",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .formatToParts(new Date(value))
    .forEach((part) => {
      result[part.type] = part.value;
    });
  return result;
}

/** Calendar day in the event's zone, as YYYY-MM-DD. */
export function dayKey(value: string | Date, timeZone: string): string {
  const p = parts(value, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

export function minutesIntoDay(value: string | Date, timeZone: string): number {
  const p = parts(value, timeZone);
  return Number(p.hour) * 60 + Number(p.minute);
}

export function formatTime(value: string | Date, timeZone: string): string {
  return formatter(currentLocale, {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value));
}

/** Format a plain calendar date (YYYY-MM-DD) without shifting it between zones. */
export function formatDay(day: string): string {
  return formatter(currentLocale, {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${day}T12:00:00Z`));
}

export function formatDateRange(start: string | null, end: string | null): string {
  if (!start) return "";
  if (!end || end === start) return formatDay(start);
  return `${formatDay(start)} – ${formatDay(end)}`;
}

export function formatTimeRange(
  start: string,
  end: string | null,
  timeZone: string,
  endTba = "end time TBA",
): string {
  if (!end) return `${formatTime(start, timeZone)} (${endTba})`;
  const endDay = dayKey(end, timeZone);
  const suffix = endDay === dayKey(start, timeZone) ? "" : ` (${formatDay(endDay)})`;
  return `${formatTime(start, timeZone)}–${formatTime(end, timeZone)}${suffix}`;
}

/** A countdown such as "45 min", "3 h 20 min" or "13 days 2 h". */
export function formatDuration(totalMinutes: number): string {
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) {
    // Intl picks the right word for the count, which matters in Slovak.
    const dayText = new Intl.NumberFormat(currentLocale, {
      style: "unit",
      unit: "day",
      unitDisplay: "long",
    }).format(days);
    // Days away, the minutes no longer matter.
    return hours > 0 ? `${dayText} ${hours} h` : dayText;
  }
  if (hours > 0) return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
  return `${minutes} min`;
}

interface Timed {
  starts_at: string;
  ends_at: string | null;
}

/** A session with no end time is never claimed to be live, because we do not know. */
export function isLive(session: Timed, now: Date): boolean {
  if (!session.ends_at) return false;
  return new Date(session.starts_at) <= now && now < new Date(session.ends_at);
}

export function isPast(session: Timed, now: Date): boolean {
  return new Date(session.ends_at ?? session.starts_at) < now;
}

export function groupByDay<T extends { starts_at: string }>(
  items: T[],
  timeZone: string,
): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = dayKey(item.starts_at, timeZone);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b));
}

/** Short weekday and day number for the day pills, from a YYYY-MM-DD calendar date. */
export function dayParts(day: string): { weekday: string; date: string } {
  const noon = new Date(`${day}T12:00:00Z`);
  return {
    weekday: formatter(currentLocale, { timeZone: "UTC", weekday: "short" }).format(noon),
    date: formatter(currentLocale, { timeZone: "UTC", day: "numeric", month: "short" }).format(noon),
  };
}

/** The zone's short name on a given date, such as CET. Falls back to the IANA name. */
export function zoneAbbreviation(value: string | Date, timeZone: string): string {
  // Always English: CET reads the same in both languages, and "SEČ" helps nobody.
  const part = formatter("en-GB", { timeZone, timeZoneName: "short" })
    .formatToParts(new Date(value))
    .find((p) => p.type === "timeZoneName");
  return part?.value ?? timeZone;
}

/** The two parts of a calendar tile, such as "4" and "Dec". */
export function dayAndMonth(day: string): { day: string; month: string } {
  const noon = new Date(`${day}T12:00:00Z`);
  return {
    day: String(noon.getUTCDate()),
    month: formatter(currentLocale, { timeZone: "UTC", month: "short" }).format(noon),
  };
}

/** A compact day such as "Thu 4 Dec", from a YYYY-MM-DD calendar date. */
export function formatShortDay(day: string): string {
  const { weekday, date } = dayParts(day);
  return `${weekday} ${date}`;
}

/** A compact range such as "4-5 Dec 2026". */
export function formatShortRange(start: string | null, end: string | null): string {
  if (!start) return "";
  const format = formatter(currentLocale, {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const noon = (day: string) => new Date(`${day}T12:00:00Z`);
  return end && end !== start
    ? format.formatRange(noon(start), noon(end))
    : format.format(noon(start));
}
