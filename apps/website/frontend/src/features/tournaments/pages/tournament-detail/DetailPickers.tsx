import { ChevronRightIcon, MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { useMemo, useState } from "react";
import type { PickerPlayer, PickerTeam } from "./detailPickerData";
import { ResultsViewHeader } from "./ResultsViewHeader";

export function DetailBackLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="sbInlineLink sbBuzzBackBtn" onClick={onClick}>
      ← {label}
    </button>
  );
}

// Rows follow the Packets list (PacketSetRow); player tiles follow the Field tab roster.
export function TeamPicker({
  teams,
  scopeLabel,
  onSelect,
}: {
  teams: PickerTeam[];
  scopeLabel: string;
  onSelect: (teamId: number) => void;
}) {
  if (teams.length === 0) return <p className="sbMuted">No teams were found for this report.</p>;

  return (
    <div>
      <ResultsViewHeader title={`Teams (${scopeLabel})`} />
      <div className="sbTeamList sbTopSpace">
        <div className="sbRows" aria-label="Teams">
          {teams.map((t) => (
            <button key={t.id} type="button" className="sbTournamentRow text-left" onClick={() => onSelect(t.id)}>
              <div className="sbPacketRowContent">
                <div className="sbRowMain">
                  {t.rank !== null ? <span className="sbMuted w-6 shrink-0 tabular-nums">{t.rank}</span> : null}
                  <div className="sbMinW0">
                    <div className="sbRowNameLine">
                      <span className="sbRowName">{t.name}</span>
                    </div>
                  </div>
                </div>

                <span className="sbMuted sbSmall tabular-nums">{t.record ?? ""}</span>

                <div className="sbRowRight">
                  <ChevronRightIcon className="sbRowChevron" aria-hidden="true" />
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PlayerPicker({
  teams,
  players,
  scopeLabel,
  onSelect,
}: {
  teams: PickerTeam[];
  players: PickerPlayer[];
  scopeLabel: string;
  onSelect: (playerId: number) => void;
}) {
  const [query, setQuery] = useState("");

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: Array<{ key: string; teamName: string; players: PickerPlayer[] }> = [];
    const teamIds = new Set(teams.map((t) => t.id));

    const addGroup = (key: string, teamName: string, members: PickerPlayer[]) => {
      // A team-name match keeps the whole roster; otherwise filter by player name.
      const teamMatches = q !== "" && teamName.toLowerCase().includes(q);
      const shown = q === "" || teamMatches ? members : members.filter((p) => p.name.toLowerCase().includes(q));
      if (shown.length > 0) out.push({ key, teamName, players: shown });
    };

    for (const t of teams) addGroup(String(t.id), t.name, players.filter((p) => p.teamId === t.id));
    addGroup(
      "none",
      "Other",
      players.filter((p) => p.teamId === null || !teamIds.has(p.teamId)),
    );
    return out;
  }, [players, query, teams]);

  if (players.length === 0) return <p className="sbMuted">No players were found for this report.</p>;

  return (
    <div>
      <ResultsViewHeader
        title={`Players (${scopeLabel})`}
        control={
          <div className="sbInputWithIcon w-60 max-w-full">
            <MagnifyingGlassIcon className="sbInputIcon" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="sbInput sbInputPadded sbInputCompact"
              placeholder={"Find a player or team…"}
              aria-label="Find a player or team"
            />
          </div>
        }
      />

      <div className="sbTabStack sbTopSpace">
        {groups.length === 0 ? (
          <div className="sbEmptyState">
            <p className="sbMuted">No players match your search.</p>
            <button type="button" className="sbPageButton sbTopSpace" onClick={() => setQuery("")}>
              Clear search
            </button>
          </div>
        ) : (
          groups.map((g) => (
            <div key={g.key}>
              <h4 className="m-0 text-sm font-semibold">{g.teamName}</h4>
              <div className="sbRosterGrid sbTopSpace">
                {g.players.map((p) => (
                  <button key={p.id} type="button" className="sbRosterRow text-left" onClick={() => onSelect(p.id)}>
                    <div className="sbStrong sbMinW0 sbRosterName">{p.name}</div>
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
