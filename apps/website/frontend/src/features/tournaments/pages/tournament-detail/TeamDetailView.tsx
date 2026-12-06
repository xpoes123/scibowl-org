import { useMemo, type ReactNode } from "react";
import { formatPacketOrRoundLabel } from "./statsText";
import { comparePointsPerTuh, formatPointsPerTuh, pointsPerTuh, pointsPerTuhLabel } from "./statsRates";
import { DetailBackLink, TeamPicker } from "./DetailPickers";
import { buildPickerTeams } from "./detailPickerData";
import { StatsViewHeader } from "./StatsViewHeader";
import type { TeamStandingsRow } from "../../types";

type TeamDetailViewProps = {
  games: Array<Record<string, string>> | null;
  gameTeams: Array<Record<string, string>> | null;
  gamePlayers: Array<Record<string, string>> | null;
  rounds: Array<Record<string, string>> | null;
  // Overall team standings, used to order the team list and show records.
  teamStandings: TeamStandingsRow[] | null;
  teamValue: string;
  onTeamChange: (value: string) => void;
  onPlayerSelect?: (playerId: number) => void;
  categoryKey: string | null;
  categoryLabel: string | null;
  gameTeamsByCategory: Array<Record<string, string>> | null;
  gamePlayersByCategory: Array<Record<string, string>> | null;
  tuhScale: number;
};

function toIntOrNull(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
}

function toInt(raw: string | undefined): number {
  return toIntOrNull(raw) ?? 0;
}

function formatRoundLabel(roundNumber: number | null, roundName: string, packetName: string): string {
  if (roundNumber === null) return "Unassigned";
  return formatPacketOrRoundLabel(roundNumber, roundName, packetName);
}

function formatFixedNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return (0).toFixed(digits);
  return value.toFixed(digits);
}

function DataTable({
  headers,
  rows,
  caption,
}: {
  headers: Array<{ key: string; label: string; numeric?: boolean }>;
  rows: Array<Record<string, ReactNode> & { __key?: string }>;
  // Screen-reader name, for a table whose visible title is the view header.
  caption?: string;
}) {
  return (
    <div className="sbDataTableWrap">
      <table className="sbDataTable">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h.key} className={h.numeric ? "sbNum" : undefined}>
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => (
            <tr key={row.__key ?? idx}>
              {headers.map((h) => (
                <td key={h.key} className={h.numeric ? "sbNum" : undefined}>
                  {row[h.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TeamDetailView({
  games,
  gameTeams,
  gamePlayers,
  rounds,
  teamStandings,
  teamValue,
  onTeamChange,
  onPlayerSelect,
  categoryKey,
  categoryLabel,
  gameTeamsByCategory,
  gamePlayersByCategory,
  tuhScale,
}: TeamDetailViewProps) {
  const pickerTeams = useMemo(() => buildPickerTeams(gameTeams, teamStandings), [gameTeams, teamStandings]);

  // An id that is not in this report (e.g. a stale link) falls back to the team list.
  const selectedTeam = useMemo(() => {
    const parsed = Number.parseInt(teamValue, 10);
    if (!Number.isFinite(parsed)) return null;
    return pickerTeams.find((t) => t.id === parsed) ?? null;
  }, [pickerTeams, teamValue]);
  const selectedTeamId = selectedTeam?.id ?? null;

  const roundsByNumber = useMemo(() => {
    const map = new Map<number, { round_name: string; packet_name: string }>();
    for (const row of rounds ?? []) {
      const roundNumber = toIntOrNull(row.round_number);
      if (roundNumber === null) continue;
      map.set(roundNumber, { round_name: row.round_name ?? "", packet_name: row.packet_name ?? "" });
    }
    return map;
  }, [rounds]);

  const gamesById = useMemo(() => {
    const map = new Map<number, { round_number: number | null; round_name: string; packet_name: string }>();
    for (const row of games ?? []) {
      const gameId = toIntOrNull(row.game_id);
      if (gameId === null) continue;
      const roundNumber = toIntOrNull(row.round_number);
      map.set(gameId, {
        round_number: roundNumber,
        round_name: row.round_name ?? "",
        packet_name: row.round_packet_name ?? row.packet_name ?? "",
      });
    }
    return map;
  }, [games]);

  const gameTeamsByGameId = useMemo(() => {
    const map = new Map<number, Array<Record<string, string>>>();
    for (const row of gameTeams ?? []) {
      const gameId = toIntOrNull(row.game_id);
      if (gameId === null) continue;
      const existing = map.get(gameId) ?? [];
      existing.push(row);
      map.set(gameId, existing);
    }
    for (const rows of map.values()) {
      rows.sort((a, b) => toInt(a.slot) - toInt(b.slot));
    }
    return map;
  }, [gameTeams]);

  const isCategoryMode = categoryKey !== null;

  const categoryTeamRows = useMemo(() => {
    if (!isCategoryMode || selectedTeamId === null) return [];
    const cat = categoryKey ?? "";
    return (gameTeamsByCategory ?? []).filter((r) => toIntOrNull(r.team_id) === selectedTeamId && (r.category ?? "") === cat);
  }, [categoryKey, gameTeamsByCategory, isCategoryMode, selectedTeamId]);

  const gamesTableRows = useMemo(() => {
    if (selectedTeamId === null) return [];

    if (isCategoryMode) {
      const categoryAggByGameId = new Map<number, { tu_pts: number; b_pts: number; c: number; i: number; n: number; bc: number; bi: number; bu: number }>();
      for (const row of categoryTeamRows) {
        const gameId = toIntOrNull(row.game_id);
        if (gameId === null) continue;
        const existing = categoryAggByGameId.get(gameId) ?? { tu_pts: 0, b_pts: 0, c: 0, i: 0, n: 0, bc: 0, bi: 0, bu: 0 };
        existing.tu_pts += toInt(row.tossup_points);
        existing.b_pts += toInt(row.bonus_points);
        existing.c += toInt(row.tossups_correct);
        existing.i += toInt(row.tossups_incorrect);
        existing.n += toInt(row.tossups_no_penalty);
        existing.bc += toInt(row.bonuses_correct);
        existing.bi += toInt(row.bonuses_incorrect);
        existing.bu += toInt(row.bonuses_unheard);
        categoryAggByGameId.set(gameId, existing);
      }

      const playedGameIds = new Set<number>();
      for (const row of gameTeams ?? []) {
        const teamId = toIntOrNull(row.team_id);
        const gameId = toIntOrNull(row.game_id);
        if (teamId === null || gameId === null) continue;
        if (teamId !== selectedTeamId) continue;
        playedGameIds.add(gameId);
      }

      const out = Array.from(playedGameIds.values()).map((gameId) => {
        const oppRows = gameTeamsByGameId.get(gameId) ?? [];
        const opp = oppRows.find((r) => toIntOrNull(r.team_id) !== selectedTeamId) ?? null;

        const g = gamesById.get(gameId) ?? null;
        const sortRound = g?.round_number ?? 999999;
        const roundInfo = g?.round_number !== null && g?.round_number !== undefined ? roundsByNumber.get(g.round_number) : null;
        const roundLabel = formatRoundLabel(g?.round_number ?? null, (roundInfo?.round_name ?? g?.round_name) || "", (roundInfo?.packet_name ?? g?.packet_name) || "");

        const agg = categoryAggByGameId.get(gameId) ?? { tu_pts: 0, b_pts: 0, c: 0, i: 0, n: 0, bc: 0, bi: 0, bu: 0 };
        const tuh = agg.c + agg.i + agg.n;
        const bh = agg.bc + agg.bi;
        const ppb = bh > 0 ? agg.b_pts / bh : 0;

        return {
          __key: String(gameId),
          __sortRound: sortRound,
          __sortGame: gameId,
          round: roundLabel,
          opponent: opp?.team_name ?? "",
          pts: agg.tu_pts + agg.b_pts,
          b_pts: agg.b_pts,
          tuh,
          bh,
          ppb: formatFixedNumber(ppb, 2),
          "4s": agg.c,
          "-4s": agg.i,
        };
      });

      out.sort((a, b) => {
        const aR = Number(a.__sortRound) || 0;
        const bR = Number(b.__sortRound) || 0;
        if (aR !== bR) return aR - bR;
        const aG = Number(a.__sortGame) || 0;
        const bG = Number(b.__sortGame) || 0;
        if (aG !== bG) return aG - bG;
        return String(a.opponent).localeCompare(String(b.opponent));
      });
      return out;
    }

    const myRows = (gameTeams ?? []).filter((r) => toIntOrNull(r.team_id) === selectedTeamId);
    const out = myRows.map((t) => {
      const gameId = toIntOrNull(t.game_id) ?? 0;
      const oppRows = gameTeamsByGameId.get(gameId) ?? [];
      const opp = oppRows.find((r) => toIntOrNull(r.team_id) !== selectedTeamId) ?? null;

      const myScore = toInt(t.score);
      const oppScore = toInt(opp?.score);
      const result = myScore > oppScore ? "W" : myScore < oppScore ? "L" : "T";

      const g = gamesById.get(gameId) ?? null;
      const sortRound = g?.round_number ?? 999999;
      const roundInfo = g?.round_number !== null && g?.round_number !== undefined ? roundsByNumber.get(g.round_number) : null;
      const roundLabel = formatRoundLabel(g?.round_number ?? null, (roundInfo?.round_name ?? g?.round_name) || "", (roundInfo?.packet_name ?? g?.packet_name) || "");

      const tuh = toInt(t.tossups_correct) + toInt(t.tossups_incorrect) + toInt(t.tossups_no_penalty);
      const bh = toInt(t.bonuses_correct) + toInt(t.bonuses_incorrect);
      const ppb = bh > 0 ? toInt(t.bonus_points) / bh : 0;

      return {
        __key: String(gameId),
        __sortRound: sortRound,
        __sortGame: gameId,
        round: roundLabel,
        opponent: opp?.team_name ?? "",
        result,
        score: myScore,
        opp: oppScore,
        b_pts: toInt(t.bonus_points),
        tuh,
        bh,
        ppb: formatFixedNumber(ppb, 2),
        "4s": toInt(t.tossups_correct),
        "-4s": toInt(t.tossups_incorrect),
      };
    });

    out.sort((a, b) => {
      const aR = Number(a.__sortRound) || 0;
      const bR = Number(b.__sortRound) || 0;
      if (aR !== bR) return aR - bR;
      const aG = Number(a.__sortGame) || 0;
      const bG = Number(b.__sortGame) || 0;
      if (aG !== bG) return aG - bG;
      return String(a.opponent).localeCompare(String(b.opponent));
    });
    return out;
  }, [categoryTeamRows, gameTeams, gameTeamsByGameId, gamesById, isCategoryMode, roundsByNumber, selectedTeamId]);

  const playerRows = useMemo(() => {
    if (selectedTeamId === null) return [];

    if (isCategoryMode) {
      const cat = categoryKey ?? "";
      type PlayerMeta = { player_id: number; player_name: string; gameIds: Set<number> };
      const playedByPlayer = new Map<number, PlayerMeta>();
      for (const row of (gamePlayers ?? []).filter((r) => toIntOrNull(r.team_id) === selectedTeamId)) {
        const playerId = toIntOrNull(row.player_id);
        if (playerId === null) continue;
        const gameId = toIntOrNull(row.game_id);
        const existing = playedByPlayer.get(playerId) ?? { player_id: playerId, player_name: row.player_name ?? "", gameIds: new Set<number>() };
        if (gameId !== null) existing.gameIds.add(gameId);
        playedByPlayer.set(playerId, existing);
      }

      // Per-category tossups heard only exist in schema version 2 facts. Without them there is
      // no per-category TUH (the overall count would overstate it), so TUH and PPNTUH show "—".
      const hasCategoryTuh = (gamePlayersByCategory ?? []).some((r) => r.tossups_heard !== undefined);
      const categoryByPlayer = new Map<number, { tu_pts: number; tuh: number; c: number; i: number; n: number }>();
      for (const row of (gamePlayersByCategory ?? []).filter(
        (r) => toIntOrNull(r.team_id) === selectedTeamId && (r.category ?? "") === cat,
      )) {
        const playerId = toIntOrNull(row.player_id);
        if (playerId === null) continue;
        const existing = categoryByPlayer.get(playerId) ?? { tu_pts: 0, tuh: 0, c: 0, i: 0, n: 0 };
        existing.tu_pts += toInt(row.tossup_points);
        existing.tuh += toInt(row.tossups_heard);
        existing.c += toInt(row.tossups_correct);
        existing.i += toInt(row.tossups_incorrect);
        existing.n += toInt(row.tossups_no_penalty);
        categoryByPlayer.set(playerId, existing);
      }

      const out = Array.from(playedByPlayer.values()).map((p) => {
        const gp = p.gameIds.size;
        const agg = categoryByPlayer.get(p.player_id) ?? { tu_pts: 0, tuh: 0, c: 0, i: 0, n: 0 };
        const rate = hasCategoryTuh ? pointsPerTuh(agg.tu_pts, agg.tuh, tuhScale) : null;
        return {
          __key: String(p.player_id),
          __rate: rate,
          player: onPlayerSelect ? (
            <button
              type="button"
              className="sbInlineLink"
              style={{ background: "none", border: "none", padding: 0, cursor: "pointer" }}
              onClick={() => onPlayerSelect(p.player_id)}
            >
              {p.player_name}
            </button>
          ) : (
            p.player_name
          ),
          gp,
          tuh: hasCategoryTuh ? agg.tuh : "—",
          "4s": agg.c,
          "-4s": agg.i,
          pts: agg.tu_pts,
          pptuh: formatPointsPerTuh(rate),
          __name: p.player_name,
        };
      });

      out.sort((a, b) => {
        const byRate = comparePointsPerTuh(a.__rate, b.__rate);
        if (byRate !== 0) return byRate;
        if (b.pts !== a.pts) return b.pts - a.pts;
        return a.__name.localeCompare(b.__name);
      });

      return out;
    }

    type Agg = { player_id: number; player_name: string; tu_pts: number; tuh: number; c: number; i: number; n: number; gameIds: Set<number> };
    const byPlayer = new Map<number, Agg>();

    for (const row of (gamePlayers ?? []).filter((r) => toIntOrNull(r.team_id) === selectedTeamId)) {
      const playerId = toIntOrNull(row.player_id);
      if (playerId === null) continue;
      const gameId = toIntOrNull(row.game_id);

      const existing =
        byPlayer.get(playerId) ??
        ({
          player_id: playerId,
          player_name: row.player_name ?? "",
          tu_pts: 0,
          tuh: 0,
          c: 0,
          i: 0,
          n: 0,
          gameIds: new Set<number>(),
        } satisfies Agg);

      if (gameId !== null) existing.gameIds.add(gameId);
      existing.tuh += toInt(row.pairs_heard);
      existing.tu_pts += toInt(row.tossup_points);
      existing.c += toInt(row.tossups_correct);
      existing.i += toInt(row.tossups_incorrect);
      existing.n += toInt(row.tossups_no_penalty);
      byPlayer.set(playerId, existing);
    }

    const out = Array.from(byPlayer.values()).map((p) => {
      const gp = p.gameIds.size;
      const rate = pointsPerTuh(p.tu_pts, p.tuh, tuhScale);
      return {
        __key: String(p.player_id),
        __rate: rate,
        player: onPlayerSelect ? (
          <button
            type="button"
            className="sbInlineLink"
            style={{ background: "none", border: "none", padding: 0, cursor: "pointer" }}
            onClick={() => onPlayerSelect(p.player_id)}
          >
            {p.player_name}
          </button>
        ) : (
          p.player_name
        ),
        gp,
        tuh: p.tuh,
        "4s": p.c,
        "-4s": p.i,
        pts: p.tu_pts,
        pptuh: formatPointsPerTuh(rate),
        __name: p.player_name,
      };
    });

    out.sort((a, b) => {
      const byRate = comparePointsPerTuh(a.__rate, b.__rate);
      if (byRate !== 0) return byRate;
      if (b.pts !== a.pts) return b.pts - a.pts;
      return a.__name.localeCompare(b.__name);
    });

    return out;
  }, [categoryKey, gamePlayers, gamePlayersByCategory, isCategoryMode, onPlayerSelect, selectedTeamId, tuhScale]);

  const scopeLabel = isCategoryMode ? (categoryLabel ?? categoryKey) : "Overall";

  if (!selectedTeam) {
    return <TeamPicker teams={pickerTeams} scopeLabel={scopeLabel} onSelect={(teamId) => onTeamChange(String(teamId))} />;
  }

  return (
    <div className="sbTabStack">
      <div>
        <StatsViewHeader
          title={
            <>
              {selectedTeam.name}
              {selectedTeam.record ? <span className="sbMuted font-normal tabular-nums"> · {selectedTeam.record}</span> : null}
            </>
          }
          scope={scopeLabel}
          control={<DetailBackLink label="All teams" onClick={() => onTeamChange("")} />}
        />
        <div className="sbTopSpace">
          <DataTable
            caption={`Games (${scopeLabel})`}
            headers={
              isCategoryMode
                ? [
                    { key: "round", label: "Round" },
                    { key: "opponent", label: "Opponent" },
                    { key: "pts", label: "Pts", numeric: true },
                    { key: "4s", label: "4s", numeric: true },
                    { key: "-4s", label: "-4s", numeric: true },
                    { key: "tuh", label: "TUH", numeric: true },
                    { key: "bh", label: "BH", numeric: true },
                    { key: "b_pts", label: "BPts", numeric: true },
                    { key: "ppb", label: "PPB", numeric: true },
                  ]
                : [
                    { key: "round", label: "Round" },
                    { key: "opponent", label: "Opponent" },
                    { key: "result", label: "R" },
                    { key: "score", label: "Pts", numeric: true },
                    { key: "opp", label: "Opp", numeric: true },
                    { key: "4s", label: "4s", numeric: true },
                    { key: "-4s", label: "-4s", numeric: true },
                    { key: "tuh", label: "TUH", numeric: true },
                    { key: "bh", label: "BH", numeric: true },
                    { key: "b_pts", label: "BPts", numeric: true },
                    { key: "ppb", label: "PPB", numeric: true },
                  ]
            }
            rows={gamesTableRows}
          />
        </div>
      </div>

      <div>
        <h3 className="m-0 text-sm font-semibold">
          {isCategoryMode ? `Player Statistics (${categoryLabel ?? categoryKey})` : "Player Statistics"}
        </h3>
        <div className="sbTopSpace">
          <DataTable
            headers={
              isCategoryMode
                ? [
                    { key: "player", label: "Player" },
                    { key: "gp", label: "GP", numeric: true },
                    { key: "tuh", label: "TUH", numeric: true },
                    { key: "4s", label: "4s", numeric: true },
                    { key: "-4s", label: "-4s", numeric: true },
                    { key: "pts", label: "Pts", numeric: true },
                    { key: "pptuh", label: pointsPerTuhLabel(tuhScale), numeric: true },
                  ]
                : [
                    { key: "player", label: "Player" },
                    { key: "gp", label: "GP", numeric: true },
                    { key: "tuh", label: "TUH", numeric: true },
                    { key: "4s", label: "4s", numeric: true },
                    { key: "-4s", label: "-4s", numeric: true },
                    { key: "pts", label: "Pts", numeric: true },
                    { key: "pptuh", label: pointsPerTuhLabel(tuhScale), numeric: true },
                  ]
            }
            rows={playerRows}
          />
        </div>
      </div>
    </div>
  );
}
