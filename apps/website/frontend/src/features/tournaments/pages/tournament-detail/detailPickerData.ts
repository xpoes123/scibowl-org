import type { TeamStandingsRow } from "../../types";

export type PickerTeam = { id: number; name: string; rank: number | null; record: string | null };
export type PickerPlayer = { id: number; name: string; teamId: number | null };

function toIntOrNull(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
}

// Teams that played in this report, in overall standings order; teams missing from standings go last, alphabetically.
export function buildPickerTeams(gameTeams: Array<Record<string, string>> | null, teamStandings: TeamStandingsRow[] | null): PickerTeam[] {
  const names = new Map<number, string>();
  for (const row of gameTeams ?? []) {
    const teamId = toIntOrNull(row.team_id);
    if (teamId === null) continue;
    names.set(teamId, row.team_name ?? `Team ${teamId}`);
  }

  const standingById = new Map<number, TeamStandingsRow>();
  for (const row of teamStandings ?? []) standingById.set(row.team_id, row);

  const out = Array.from(names.entries()).map(([id, name]) => {
    const s = standingById.get(id);
    const record = s && s.wins !== undefined && s.losses !== undefined ? `${s.wins}-${s.losses}` : null;
    return { id, name, rank: s?.rank ?? null, record };
  });

  out.sort((a, b) => {
    if (a.rank !== null && b.rank !== null && a.rank !== b.rank) return a.rank - b.rank;
    if (a.rank !== null && b.rank === null) return -1;
    if (a.rank === null && b.rank !== null) return 1;
    return a.name.localeCompare(b.name);
  });
  return out;
}

export function buildPickerPlayers(gamePlayers: Array<Record<string, string>> | null): PickerPlayer[] {
  const map = new Map<number, PickerPlayer>();
  for (const row of gamePlayers ?? []) {
    const playerId = toIntOrNull(row.player_id);
    if (playerId === null || map.has(playerId)) continue;
    map.set(playerId, { id: playerId, name: row.player_name ?? `Player ${playerId}`, teamId: toIntOrNull(row.team_id) });
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}
