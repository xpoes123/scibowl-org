// Data for the live status page (?status=<slug>), from /api/moss-status (api/moss-status.ts).

export type LiveGame = {
  packet_year: number;
  packet_name: string;
  game_instance_id: string;
  started_at: string | null;
  updated_at: string;
  teams: { name: string; score: number }[];
  current_tossup: number;
  total_tossups: number;
  ended_early: boolean;
  finished: boolean;
  // MoSS was closed without the end-of-game export.
  closed: boolean;
};

export type LiveStatusResponse = {
  format: "moss_live_status";
  version: 1;
  tournament_slug: string;
  since: string;
  generated_at: string;
  games: LiveGame[];
};

export type GameState = "live" | "closed" | "idle" | "finished";

export type GameCard = {
  game: LiveGame;
  state: GameState;
  // Games on the same packet between the same two teams, this one included. More than one means several
  // moderators are tracking the same match; the page shows them all and leaves it to the TD.
  trackers: number;
};

export type PacketSection = {
  key: string;
  packetName: string;
  cards: GameCard[];
  allFinished: boolean;
};

// A game with no upload for this long is shown as idle.
export const IDLE_AFTER_MS = 5 * 60_000;

const STATE_RANK: Record<GameState, number> = { live: 0, closed: 1, idle: 2, finished: 3 };

export function normalizeTeamName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

// Anyone can upload a snapshot, so only games between two teams on the tournament's roster are shown.
// Without a roster (null) every game is shown.
export function filterToRoster(games: LiveGame[], rosterTeamNames: Set<string> | null): LiveGame[] {
  if (!rosterTeamNames) return games;
  return games.filter((g) => g.teams.every((t) => rosterTeamNames.has(normalizeTeamName(t.name))));
}

// A game is over once the end-of-game export happened or the moderator ended it early.
export function gameState(game: LiveGame, nowMs: number): GameState {
  if (game.finished || game.ended_early) return "finished";
  if (game.closed) return "closed";
  const updatedMs = Date.parse(game.updated_at);
  return Number.isFinite(updatedMs) && nowMs - updatedMs > IDLE_AFTER_MS ? "idle" : "live";
}

// One section per packet name: the year is not part of it, so packets that share a name are shown together.
function packetKey(game: LiveGame): string {
  return game.packet_name.trim();
}

function matchKey(game: LiveGame): string {
  const teams = game.teams.map((t) => normalizeTeamName(t.name)).sort();
  return `${packetKey(game)}\u0000${teams.join("\u0000")}`;
}

// Teams in alphabetical order, so every card for the same match reads the same way.
function withTeamsInNameOrder(game: LiveGame): LiveGame {
  const teams = [...game.teams].sort((a, b) => normalizeTeamName(a.name).localeCompare(normalizeTeamName(b.name)));
  return { ...game, teams };
}

// Sections in packet name order ("Round 2" before "Round 10"), so they never move while the page is open.
// Within a section, matches are ordered live, then closed, then idle, then finished, then by team names; several
// trackers of one match stay side by side, placed by the most active of them. A closed tracker is dropped once a
// newer tracker of the same match exists: the match was picked up again. Idle trackers stay (a laptop may wake up).
export function groupGamesByPacket(games: LiveGame[], nowMs: number): PacketSection[] {
  const gamesByMatch = new Map<string, LiveGame[]>();
  for (const game of games) {
    const key = matchKey(game);
    gamesByMatch.set(key, [...(gamesByMatch.get(key) ?? []), game]);
  }

  const matchesByPacket = new Map<string, { key: string; cards: GameCard[] }[]>();
  for (const [key, matchGames] of gamesByMatch) {
    const current = matchGames.filter(
      (game) =>
        gameState(game, nowMs) !== "closed" ||
        // Game ids start with their creation time, so a larger id is a newer tracker.
        !matchGames.some((other) => other.game_instance_id > game.game_instance_id)
    );
    const cards = current
      .map((game) => ({ game: withTeamsInNameOrder(game), state: gameState(game, nowMs), trackers: current.length }))
      .sort((a, b) => STATE_RANK[a.state] - STATE_RANK[b.state] || a.game.game_instance_id.localeCompare(b.game.game_instance_id));
    const packet = packetKey(matchGames[0]);
    matchesByPacket.set(packet, [...(matchesByPacket.get(packet) ?? []), { key, cards }]);
  }

  const sections = [...matchesByPacket.entries()].map(([key, matches]) => {
    matches.sort((a, b) => STATE_RANK[a.cards[0].state] - STATE_RANK[b.cards[0].state] || a.key.localeCompare(b.key));
    const cards = matches.flatMap((m) => m.cards);
    return { key, packetName: cards[0].game.packet_name, cards, allFinished: cards.every((c) => c.state === "finished") };
  });
  return sections.sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true, sensitivity: "base" }));
}
