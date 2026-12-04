// Calendar dates in a tournament's own time zone (tournaments.json gives an IANA zone and YYYY-MM-DD dates).

export function getDateYmdInTimeZone(now: Date, timeZone: string): string | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);

    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    if (!year || !month || !day) return null;
    return `${year}-${month}-${day}`;
  } catch {
    return null;
  }
}

// How far the zone's wall clock is ahead of UTC at an instant, in ms.
function zoneOffsetMs(instantMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instantMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const wallMs = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return wallMs - Math.floor(instantMs / 1000) * 1000;
}

// The instant the current day began in the zone, e.g. 08:00Z for midnight in Los Angeles during PST.
export function startOfDayInTimeZone(now: Date, timeZone: string): Date | null {
  const ymd = getDateYmdInTimeZone(now, timeZone);
  if (!ymd) return null;
  const [y, m, d] = ymd.split("-").map(Number);
  const midnightAsUtc = Date.UTC(y, m - 1, d);
  // Correct with the offset at the first guess, then again in case that guess fell across a DST change.
  const firstGuess = midnightAsUtc - zoneOffsetMs(midnightAsUtc, timeZone);
  return new Date(midnightAsUtc - zoneOffsetMs(firstGuess, timeZone));
}

export function isTournamentDay(dates: { start: string; end: string }, timeZone: string, now: Date): boolean {
  const today = getDateYmdInTimeZone(now, timeZone);
  return today !== null && dates.start <= today && today <= dates.end;
}
