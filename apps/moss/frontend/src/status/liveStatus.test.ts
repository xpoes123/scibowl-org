import { describe, expect, it } from "vitest";
import { filterToRoster, gameState, groupGamesByPacket, normalizeTeamName, type LiveGame } from "./liveStatus";

const NOW = Date.parse("2026-12-05T20:00:00.000Z");

function game(overrides: Partial<LiveGame> & { teamNames?: [string, string] } = {}): LiveGame {
  const { teamNames = ["Lowell A", "Monta Vista B"], ...rest } = overrides;
  return {
    packet_year: 2026,
    packet_name: "Round 3",
    game_instance_id: `20261205T183045Z_${Math.random().toString(36).slice(2, 9)}`,
    started_at: "2026-12-05T18:30:45.000Z",
    updated_at: "2026-12-05T19:59:30.000Z",
    teams: teamNames.map((name) => ({ name, score: 0 })),
    current_tossup: 5,
    total_tossups: 25,
    ended_early: false,
    finished: false,
    closed: false,
    ...rest,
  };
}

describe("filterToRoster", () => {
  const roster = new Set(["Lowell A", "Monta Vista B"].map(normalizeTeamName));

  it("keeps games between two roster teams, ignoring case and extra spaces", () => {
    expect(filterToRoster([game({ teamNames: ["lowell  a", " Monta Vista B"] })], roster)).toHaveLength(1);
  });

  it("drops games with a team that is not on the roster", () => {
    expect(filterToRoster([game({ teamNames: ["Lowell A", "Not A Team"] })], roster)).toHaveLength(0);
  });

  it("keeps everything when the tournament has no roster", () => {
    expect(filterToRoster([game({ teamNames: ["Anything", "Else"] })], null)).toHaveLength(1);
  });
});

describe("gameState", () => {
  it("is finished once the end-of-game export happened", () => {
    expect(gameState(game({ finished: true }), NOW)).toBe("finished");
  });

  it("is finished once the moderator ended the game early", () => {
    expect(gameState(game({ ended_early: true }), NOW)).toBe("finished");
  });

  it("is closed when MoSS was closed without the end-of-game export", () => {
    expect(gameState(game({ closed: true }), NOW)).toBe("closed");
  });

  it("is finished rather than closed when the game had ended", () => {
    expect(gameState(game({ closed: true, ended_early: true }), NOW)).toBe("finished");
  });

  it("is idle after five minutes without an update", () => {
    expect(gameState(game({ updated_at: "2026-12-05T19:54:00.000Z" }), NOW)).toBe("idle");
    expect(gameState(game({ updated_at: "2026-12-05T19:56:00.000Z" }), NOW)).toBe("live");
  });
});

describe("groupGamesByPacket", () => {
  it("orders sections by packet name, numbers in numeric order, whatever their games' states", () => {
    const sections = groupGamesByPacket(
      [
        game({ packet_name: "Round 10" }),
        game({ packet_name: "Round 2", finished: true }),
        game({ packet_name: "Round 1", finished: true }),
      ],
      NOW
    );
    expect(sections.map((s) => s.packetName)).toEqual(["Round 1", "Round 2", "Round 10"]);
    expect(sections.map((s) => s.allFinished)).toEqual([true, true, false]);
  });

  it("makes one section per packet name, whatever the packet year", () => {
    const sections = groupGamesByPacket(
      [game({ packet_year: 2025, teamNames: ["A", "B"] }), game({ packet_year: 2026, teamNames: ["C", "D"] })],
      NOW
    );
    expect(sections.map((s) => [s.packetName, s.cards.length])).toEqual([["Round 3", 2]]);
  });

  it("orders cards live, closed, idle, finished", () => {
    const [section] = groupGamesByPacket(
      [
        game({ teamNames: ["A", "B"], finished: true }),
        game({ teamNames: ["C", "D"], updated_at: "2026-12-05T19:00:00.000Z" }),
        game({ teamNames: ["E", "F"] }),
        game({ teamNames: ["G", "H"], closed: true }),
      ],
      NOW
    );
    expect(section.cards.map((c) => c.state)).toEqual(["live", "closed", "idle", "finished"]);
  });

  it("drops a closed tracker once the match was started again", () => {
    const [section] = groupGamesByPacket(
      [
        game({ teamNames: ["A", "B"], game_instance_id: "20261205T183000Z_old0001", closed: true }),
        game({ teamNames: ["B", "A"], game_instance_id: "20261205T190000Z_new0001" }),
      ],
      NOW
    );
    expect(section.cards.map((c) => [c.game.game_instance_id, c.trackers])).toEqual([["20261205T190000Z_new0001", 1]]);
  });

  it("keeps an idle tracker next to a newer one", () => {
    const [section] = groupGamesByPacket(
      [
        game({ teamNames: ["A", "B"], game_instance_id: "20261205T183000Z_old0001", updated_at: "2026-12-05T19:00:00.000Z" }),
        game({ teamNames: ["A", "B"], game_instance_id: "20261205T190000Z_new0001" }),
      ],
      NOW
    );
    expect(section.cards.map((c) => [c.state, c.trackers])).toEqual([
      ["live", 2],
      ["idle", 2],
    ]);
  });

  it("keeps a closed tracker that is the newest of its match", () => {
    const [section] = groupGamesByPacket(
      [
        game({ teamNames: ["A", "B"], game_instance_id: "20261205T183000Z_old0001" }),
        game({ teamNames: ["A", "B"], game_instance_id: "20261205T190000Z_new0001", closed: true }),
      ],
      NOW
    );
    expect(section.cards.map((c) => c.state)).toEqual(["live", "closed"]);
  });

  it("counts several moderators tracking the same match", () => {
    const [section] = groupGamesByPacket(
      [game({ teamNames: ["Lowell A", "Monta Vista B"] }), game({ teamNames: ["monta vista b", "Lowell A"] }), game({ teamNames: ["C", "D"] })],
      NOW
    );
    expect(section.cards.map((c) => c.trackers).sort()).toEqual([1, 2, 2]);
  });

  it("keeps a match's trackers side by side, with the teams in the same order on each card", () => {
    const [section] = groupGamesByPacket(
      [
        game({ teamNames: ["Archbishop Mitty B", "BASIS Silicon Valley"], game_instance_id: "20261205T183000Z_aaaaaaa" }),
        game({ teamNames: ["Albany", "Beckman"] }),
        game({ teamNames: ["BASIS Silicon Valley", "Archbishop Mitty B"], game_instance_id: "20261205T183000Z_bbbbbbb" }),
      ],
      NOW
    );
    expect(section.cards.map((c) => c.game.teams.map((t) => t.name).join(" / "))).toEqual([
      "Albany / Beckman",
      "Archbishop Mitty B / BASIS Silicon Valley",
      "Archbishop Mitty B / BASIS Silicon Valley",
    ]);
  });

  it("places a match by its most active tracker", () => {
    const [section] = groupGamesByPacket(
      [
        game({ teamNames: ["C", "D"] }),
        game({ teamNames: ["A", "B"], updated_at: "2026-12-05T19:00:00.000Z" }),
        game({ teamNames: ["B", "A"] }),
      ],
      NOW
    );
    expect(section.cards.map((c) => `${c.game.teams[0].name}${c.game.teams[1].name} ${c.state}`)).toEqual([
      "AB live",
      "AB idle",
      "CD live",
    ]);
  });
});
