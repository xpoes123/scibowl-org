import type { TournamentDivision, TournamentStatus, TournamentSummary } from "../types";

// Temporary: three alternative designs for /tournaments, chosen with ?design=a, b or c.
export type ListDesign = "a" | "b" | "c";

export type ListedTournament = TournamentSummary & { lifecycleStatus: TournamentStatus };

export function parseListDesign(value: string | null): ListDesign | null {
  const normalized = value?.trim().toLowerCase();
  return normalized === "a" || normalized === "b" || normalized === "c" ? normalized : null;
}

/** The switcher belongs on previews and local builds, never on the production domain. */
export function showDesignSwitcher(): boolean {
  const { hostname } = window.location;
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".vercel.app");
}

const LEVEL_ORDER: TournamentDivision[] = ["MS", "HS", "UG", "OPEN"];

export const LEVEL_NAMES: Record<TournamentDivision, string> = {
  MS: "Middle school",
  HS: "High school",
  UG: "Undergraduate",
  OPEN: "Open",
};

export function sortLevels(levels: TournamentDivision[]): TournamentDivision[] {
  return LEVEL_ORDER.filter((level) => levels.includes(level));
}

/** "Middle school, high school" */
export function formatLevelsInWords(levels: TournamentDivision[]): string {
  const words = sortLevels(levels)
    .map((level) => LEVEL_NAMES[level].toLowerCase())
    .join(", ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function formatPlace(tournament: TournamentSummary): string {
  return tournament.location ? `${tournament.location.city}, ${tournament.location.state}` : "Online";
}

function toDate(iso: string): Date {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
}

const monthDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const weekdayMonthDay = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" });
const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short" });
const month = new Intl.DateTimeFormat("en-US", { month: "long" });

/** "Sat, Dec 5", "Dec 5–7" or "Nov 30–Dec 3" */
export function formatDays(start: string, end: string): string {
  if (start === end) return weekdayMonthDay.format(toDate(start));
  if (start.slice(0, 7) === end.slice(0, 7)) return `${monthDay.format(toDate(start))}\u2013${toDate(end).getDate()}`;
  return `${monthDay.format(toDate(start))}\u2013${monthDay.format(toDate(end))}`;
}

export type DayParts = { day: string; note: string } | { range: [string, string] };

/** Date for a row that already sits under its month: "5" + "Sat", or the full range when it crosses months. */
export function getDayParts(start: string, end: string): DayParts {
  const startDate = toDate(start);
  const endDate = toDate(end);
  if (start === end) return { day: String(startDate.getDate()), note: weekday.format(startDate) };
  if (start.slice(0, 7) === end.slice(0, 7)) {
    return {
      day: `${startDate.getDate()}\u2013${endDate.getDate()}`,
      note: `${weekday.format(startDate)}\u2013${weekday.format(endDate)}`,
    };
  }
  return { range: [monthDay.format(startDate), monthDay.format(endDate)] };
}

/** The date the list is sorted by: finished events by their end, the others by their start. */
export function getSortDate(tournament: ListedTournament): string {
  return tournament.lifecycleStatus === "FINISHED" ? tournament.dates.end : tournament.dates.start;
}

export function getMonthName(iso: string): string {
  return month.format(toDate(iso));
}

/** "Today", "Tomorrow" or "In 12 days", counted in the viewer's calendar days. */
export function formatCountdown(start: string): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((toDate(start).getTime() - today.getTime()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

export const STATUS_HEADINGS: Record<TournamentStatus, string> = {
  LIVE: "Live now",
  UPCOMING: "Upcoming",
  FINISHED: "Finished",
};

/** Splits an already sorted list into runs that share a key. */
export function groupRuns<T>(items: T[], getKey: (item: T) => string): Array<{ key: string; items: T[] }> {
  const groups: Array<{ key: string; items: T[] }> = [];
  for (const item of items) {
    const key = getKey(item);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, items: [item] });
  }
  return groups;
}
