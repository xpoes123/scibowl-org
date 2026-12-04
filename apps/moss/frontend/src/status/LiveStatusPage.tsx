import { useEffect, useMemo, useState } from "react";
import { isTournamentDay, startOfDayInTimeZone } from "../domain/tournamentDates";
import type { MossTournament } from "../ui/TournamentChooserModal";
import {
  filterToRoster,
  groupGamesByPacket,
  normalizeTeamName,
  type GameCard,
  type LiveGame,
  type LiveStatusResponse,
} from "./liveStatus";

const POLL_MS = 15_000;
const CLOCK_TICK_MS = 5_000;

type Props = {
  slug: string;
  tournament: MossTournament | null;
  rosterUrl: string;
};

function formatAgo(thenMs: number, nowMs: number): string {
  const seconds = Math.max(0, Math.round((nowMs - thenMs) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.floor(minutes / 60)}h ago`;
}

// Team names on the tournament's roster, or null when it has none (then every game is shown).
function useRosterTeamNames(rosterUrl: string): Set<string> | null | undefined {
  const [names, setNames] = useState<Set<string> | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let next: Set<string> | null = null;
      try {
        const response = await fetch(rosterUrl, { headers: { Accept: "application/json" } });
        if (response.ok) {
          const roster = (await response.json()) as { teams?: { name?: unknown }[] };
          const list = (roster.teams ?? [])
            .map((t) => (typeof t.name === "string" ? normalizeTeamName(t.name) : ""))
            .filter(Boolean);
          if (list.length) next = new Set(list);
        }
      } catch {
        // No roster file (or not JSON): show every game.
      }
      if (!cancelled) setNames(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [rosterUrl]);
  return names;
}

function useLiveGames(slug: string, timeZone: string | null, enabled: boolean) {
  const [state, setState] = useState<{ games: LiveGame[]; fetchedAtMs: number } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled || !timeZone) return;
    let cancelled = false;

    async function load() {
      if (document.hidden) return;
      const params = new URLSearchParams({ slug });
      const since = startOfDayInTimeZone(new Date(), timeZone!);
      if (since) params.set("since", since.toISOString());
      try {
        const response = await fetch(`/api/moss-status?${params}`, { headers: { Accept: "application/json" } });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = (await response.json()) as LiveStatusResponse;
        if (cancelled) return;
        setState({ games: body.games ?? [], fetchedAtMs: Date.now() });
        setFailed(false);
      } catch (e) {
        console.warn("Live status refresh failed", e);
        if (!cancelled) setFailed(true);
      }
    }

    void load();
    const id = window.setInterval(load, POLL_MS);
    const onVisibilityChange = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [enabled, slug, timeZone]);

  return { data: state, failed };
}

function LiveGameCard({ card, nowMs, timeFormatter }: { card: GameCard; nowMs: number; timeFormatter: Intl.DateTimeFormat }) {
  const { game, state, trackers } = card;
  const topScore = Math.max(...game.teams.map((t) => t.score));
  const isTied = game.teams.every((t) => t.score === topScore);
  const startedMs = game.started_at ? Date.parse(game.started_at) : NaN;
  const isOver = state === "finished";

  return (
    <div className={`liveCard liveCard-${state}`}>
      {game.teams.map((team, i) => (
        <div key={i} className={`liveCardTeam${!isTied && team.score === topScore ? " liveCardLeader" : ""}`}>
          <span className="liveCardTeamName">{team.name}</span>
          <span className="liveCardScore">{team.score}</span>
        </div>
      ))}
      <div className="liveCardMeta">
        <span>{isOver ? "Final" : `TU ${game.current_tossup}/${game.total_tossups}`}</span>
        {Number.isFinite(startedMs) && <span>Started {timeFormatter.format(startedMs)}</span>}
      </div>
      <div className="liveCardMeta">
        <span className="liveCardUpdated">
          <span className={`liveDot liveDot-${state}`} aria-hidden="true" />
          {formatAgo(Date.parse(game.updated_at), nowMs)}
        </span>
        {trackers > 1 && <span className="liveCardBadge">{trackers} trackers</span>}
      </div>
    </div>
  );
}

export default function LiveStatusPage({ slug, tournament, rosterUrl }: Props) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), CLOCK_TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    document.title = `${tournament?.name ?? slug} - MoSS`;
  }, [slug, tournament]);

  // Dev only: &anyday shows today's games even when the tournament is not on today.
  const ignoreDates = import.meta.env.DEV && new URLSearchParams(window.location.search).has("anyday");
  const onTournamentDay = tournament
    ? ignoreDates || isTournamentDay(tournament.dates, tournament.timezone, new Date(nowMs))
    : false;
  const rosterTeamNames = useRosterTeamNames(rosterUrl);
  const { data, failed } = useLiveGames(slug, tournament?.timezone ?? null, onTournamentDay);

  const sections = useMemo(
    () => (data && rosterTeamNames !== undefined ? groupGamesByPacket(filterToRoster(data.games, rosterTeamNames), nowMs) : null),
    [data, rosterTeamNames, nowMs]
  );
  const timeFormatter = useMemo(
    () => new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone: tournament?.timezone }),
    [tournament?.timezone]
  );

  return (
    <main className="liveStatusPage">
      <header className="liveStatusHeader">
        <h1 className="liveStatusTitle">{tournament?.name ?? slug}</h1>
        {onTournamentDay && (
          <div className="liveStatusHeaderMeta">
            <span className="liveCardBadge">Unofficial</span>
            {data && <span className={failed ? "liveStatusFailed" : undefined}>Updated {formatAgo(data.fetchedAtMs, nowMs)}</span>}
          </div>
        )}
      </header>

      {!tournament ? (
        <p className="liveStatusEmpty">Unknown tournament.</p>
      ) : !onTournamentDay ? (
        <p className="liveStatusEmpty">
          No live games today. <a href={`https://scibowl.live/tournaments/${encodeURIComponent(slug)}`}>Tournament page</a>
        </p>
      ) : !sections ? (
        <p className="liveStatusEmpty">{failed ? "Couldn't load games." : "Loading…"}</p>
      ) : !sections.length ? (
        <p className="liveStatusEmpty">No games yet today.</p>
      ) : (
        sections.map((section) => (
          <details key={section.key} className="liveSection" open={!section.allFinished}>
            <summary className="liveSectionHeader">
              <span className="liveSectionTitle">{section.packetName}</span>
              <span className="liveSectionCount">
                {section.cards.length} {section.cards.length === 1 ? "game" : "games"}
              </span>
            </summary>
            <div className="liveCardGrid">
              {section.cards.map((card) => (
                <LiveGameCard key={card.game.game_instance_id} card={card} nowMs={nowMs} timeFormatter={timeFormatter} />
              ))}
            </div>
          </details>
        ))
      )}
    </main>
  );
}
