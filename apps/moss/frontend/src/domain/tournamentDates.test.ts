import { describe, expect, it } from "vitest";
import { isTournamentDay, startOfDayInTimeZone } from "./tournamentDates";

describe("startOfDayInTimeZone", () => {
  it("finds local midnight in standard time", () => {
    // 5pm Pacific on Dec 5 is already Dec 6 in UTC; the day still began at midnight Pacific.
    expect(startOfDayInTimeZone(new Date("2026-12-06T01:00:00.000Z"), "America/Los_Angeles")?.toISOString()).toBe(
      "2026-12-05T08:00:00.000Z"
    );
  });

  it("finds local midnight in daylight time", () => {
    expect(startOfDayInTimeZone(new Date("2026-07-04T18:00:00.000Z"), "America/Chicago")?.toISOString()).toBe(
      "2026-07-04T05:00:00.000Z"
    );
  });

  it("returns null for an unknown zone", () => {
    expect(startOfDayInTimeZone(new Date(), "Not/AZone")).toBeNull();
  });
});

describe("isTournamentDay", () => {
  const dates = { start: "2026-12-05", end: "2026-12-06" };

  it("is true on each day of the tournament in its own zone", () => {
    expect(isTournamentDay(dates, "America/Los_Angeles", new Date("2026-12-05T08:00:00.000Z"))).toBe(true);
    expect(isTournamentDay(dates, "America/Los_Angeles", new Date("2026-12-07T07:59:00.000Z"))).toBe(true);
  });

  it("is false before and after", () => {
    expect(isTournamentDay(dates, "America/Los_Angeles", new Date("2026-12-05T07:59:00.000Z"))).toBe(false);
    expect(isTournamentDay(dates, "America/Los_Angeles", new Date("2026-12-07T08:00:00.000Z"))).toBe(false);
  });
});
