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
};

export type LiveStatusResponse = {
  format: "moss_live_status";
  version: 1;
  tournament_slug: string;
  since: string;
  generated_at: string;
  games: LiveGame[];
};

export type GameState = "live" | "idle" | "finished";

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
export const IDLE_AFTER_MS = 10 * 60_000;

const STATE_RANK: Record<GameState, number> = { live: 0, idle: 1, finished: 2 };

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

// Sections with a live game come first, then by the most recently started game. Within a section, matches are
// ordered live, then idle, then finished, then by team names; several trackers of one match stay side by side,
// placed by the most active of them.
export function groupGamesByPacket(games: LiveGame[], nowMs: number): PacketSection[] {
  const gamesByMatch = new Map<string, LiveGame[]>();
  for (const game of games) {
    const key = matchKey(game);
    gamesByMatch.set(key, [...(gamesByMatch.get(key) ?? []), game]);
  }

  const matchesByPacket = new Map<string, { key: string; cards: GameCard[] }[]>();
  for (const [key, matchGames] of gamesByMatch) {
    const cards = matchGames
      .map((game) => ({ game: withTeamsInNameOrder(game), state: gameState(game, nowMs), trackers: matchGames.length }))
      .sort((a, b) => STATE_RANK[a.state] - STATE_RANK[b.state] || a.game.game_instance_id.localeCompare(b.game.game_instance_id));
    const packet = packetKey(matchGames[0]);
    matchesByPacket.set(packet, [...(matchesByPacket.get(packet) ?? []), { key, cards }]);
  }

  const sections = [...matchesByPacket.entries()].map(([key, matches]) => {
    matches.sort((a, b) => STATE_RANK[a.cards[0].state] - STATE_RANK[b.cards[0].state] || a.key.localeCompare(b.key));
    const cards = matches.flatMap((m) => m.cards);
    return {
      key,
      packetName: cards[0].game.packet_name,
      cards,
      allFinished: cards.every((c) => c.state === "finished"),
      bestRank: STATE_RANK[cards[0].state],
      latestStart: Math.max(...cards.map((c) => Date.parse(c.game.started_at ?? "") || 0)),
    };
  });
  sections.sort((a, b) => a.bestRank - b.bestRank || b.latestStart - a.latestStart);
  return sections.map(({ key, packetName, cards, allFinished }) => ({ key, packetName, cards, allFinished }));
}
