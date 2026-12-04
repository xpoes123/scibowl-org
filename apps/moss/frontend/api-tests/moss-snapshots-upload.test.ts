import { describe, expect, it } from "vitest";
import { buildGameStatus, startedAtFromGameInstanceId } from "../api/moss-snapshots/upload";

const meta = {
  tournament_slug: "example-invitational",
  packet_year: 2026,
  packet_name: "Round 3",
  team_a: "Lowell A",
  team_b: "Monta Vista B",
  game_instance_id: "20261205T183045Z_0a1b2c3",
};

const now = new Date("2026-12-05T19:00:00.000Z");

function validStatus() {
  return {
    teams: [
      { name: "Monta Vista B", score: 86 },
      { name: "Lowell A", score: 112 },
    ],
    current_tossup: 17,
    total_tossups: 25,
    ended_early: false,
    finished: false,
  };
}

describe("buildGameStatus", () => {
  it("builds the status record from the snapshot meta and the client's status", () => {
    expect(buildGameStatus(meta, validStatus(), now)).toEqual({
      format: "moss_game_status",
      version: 1,
      tournament_slug: "example-invitational",
      packet_year: 2026,
      packet_name: "Round 3",
      game_instance_id: "20261205T183045Z_0a1b2c3",
      started_at: "2026-12-05T18:30:45.000Z",
      updated_at: "2026-12-05T19:00:00.000Z",
      teams: [
        { name: "Monta Vista B", score: 86 },
        { name: "Lowell A", score: 112 },
      ],
      current_tossup: 17,
      total_tossups: 25,
      ended_early: false,
      finished: false,
    });
  });

  it("drops fields it does not know, so packet text sent alongside never reaches status.json", () => {
    const leaky = {
      ...validStatus(),
      question: "What organelle is the site of oxidative phosphorylation?",
      teams: validStatus().teams.map((t) => ({ ...t, buzz_token: "organelle" })),
    };
    const json = JSON.stringify(buildGameStatus(meta, leaky, now));
    expect(json).not.toContain("organelle");
  });

  it.each([
    ["one team", { teams: [{ name: "Lowell A", score: 0 }] }],
    ["a non-integer score", { teams: [{ name: "Lowell A", score: 1.5 }, { name: "Monta Vista B", score: 0 }] }],
    ["an empty team name", { teams: [{ name: " ", score: 0 }, { name: "Monta Vista B", score: 0 }] }],
    ["a team name that is too long", { teams: [{ name: "x".repeat(81), score: 0 }, { name: "B", score: 0 }] }],
    ["a tossup past the end", { current_tossup: 26 }],
    ["tossup zero", { current_tossup: 0 }],
    ["a string flag", { finished: "yes" }],
  ])("rejects %s", (_label, override) => {
    expect(() => buildGameStatus(meta, { ...validStatus(), ...override }, now)).toThrow();
  });
});

describe("startedAtFromGameInstanceId", () => {
  it("reads the UTC time at the start of the id", () => {
    expect(startedAtFromGameInstanceId("20260222T193045Z_abc1234")).toBe("2026-02-22T19:30:45.000Z");
  });

  it("returns null for ids without a timestamp", () => {
    expect(startedAtFromGameInstanceId("custom_game_id")).toBeNull();
  });
});
