import { ArrowLeftIcon, MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { useMemo, useState, type ReactNode } from "react";
import type { PickerPlayer, PickerTeam } from "./detailPickerData";

export function DetailBackLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="sbInlineLink sbPickerBack" onClick={onClick}>
      <ArrowLeftIcon className="sbPickerBackIcon" aria-hidden="true" />
      {label}
    </button>
  );
}

function PickerItem({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="sbPickerItem" onClick={onClick}>
      {children}
    </button>
  );
}

export function TeamPicker({ teams, onSelect }: { teams: PickerTeam[]; onSelect: (teamId: number) => void }) {
  if (teams.length === 0) return <p className="sbMuted">No teams were found for this report.</p>;

  return (
    <div className="sbTabStack">
      <p className="sbMuted sbSmall">Choose a team to see its games and player statistics.</p>
      <div className="sbPickerGrid" aria-label="Teams">
        {teams.map((t) => (
          <PickerItem key={t.id} onClick={() => onSelect(t.id)}>
            {t.rank !== null ? <span className="sbPickerRank">{t.rank}</span> : null}
            <span className="sbPickerName">{t.name}</span>
            {t.record ? <span className="sbPickerMeta">{t.record}</span> : null}
          </PickerItem>
        ))}
      </div>
    </div>
  );
}

export function PlayerPicker({
  teams,
  players,
  onSelect,
}: {
  teams: PickerTeam[];
  players: PickerPlayer[];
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
    <div className="sbTabStack">
      <div className="sbListingControls">
        <label className="sbField" style={{ flex: "0 1 340px" }}>
          <span className="sbFieldLabel">Find a player</span>
          <div className="sbInputWithIcon">
            <MagnifyingGlassIcon className="sbInputIcon" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="sbInput sbInputPadded"
              placeholder={"Player or team…"}
            />
          </div>
        </label>
      </div>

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
            <h3 className="m-0 text-sm font-semibold">{g.teamName}</h3>
            <div className="sbPickerGrid sbTopSpace">
              {g.players.map((p) => (
                <PickerItem key={p.id} onClick={() => onSelect(p.id)}>
                  <span className="sbPickerName">{p.name}</span>
                </PickerItem>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
