import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { isTournamentDay, startOfDayInTimeZone } from "../domain/tournamentDates";
import type { MossTournament } from "../ui/TournamentChooserModal";
import {
  filterToRoster,
  groupGamesByPacket,
  normalizeTeamName,
  type GameCard,
  type GameState,
  type LiveGame,
  type LiveStatusResponse,
  type PacketSection,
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

// The tournament chooser's status badges (chooserBadge*), with IDLE in the plain badge.
// CLOSED uses the website's cancelled badge colors.
const STATE_BADGE_CLASS: Record<GameState, string> = {
  live: "chooserBadge chooserBadgeLIVE",
  closed: "chooserBadge chooserBadgeCLOSED",
  idle: "chooserBadge",
  finished: "chooserBadge chooserBadgeFINISHED",
};

function LiveGameCard({ card, nowMs, timeFormatter }: { card: GameCard; nowMs: number; timeFormatter: Intl.DateTimeFormat }) {
  const { game, state, trackers } = card;
  const topScore = Math.max(...game.teams.map((t) => t.score));
  const isTied = game.teams.every((t) => t.score === topScore);
  const startedMs = game.started_at ? Date.parse(game.started_at) : NaN;

  return (
    <div className="liveGameTile">
      {game.teams.map((team, i) => (
        <div key={i} className={!isTied && team.score === topScore ? "liveGameTeam liveGameLeader" : "liveGameTeam"}>
          <span className="liveGameTeamName">{team.name}</span>
          <span>{team.score}</span>
        </div>
      ))}
      <div className="liveGameMeta">
        <span>{`TU ${game.current_tossup}/${game.total_tossups}`}</span>
        {Number.isFinite(startedMs) && <span>Started {timeFormatter.format(startedMs)}</span>}
      </div>
      <div className="liveGameMeta">
        <span className="liveGameBadges">
          <span className={STATE_BADGE_CLASS[state]}>
            {state === "live" && <span className="chooserLivePulse" aria-hidden="true" />}
            {state.toUpperCase()}
          </span>
          {trackers > 1 && <span className="chooserBadge">{trackers} trackers</span>}
        </span>
        <span>{formatAgo(Date.parse(game.updated_at), nowMs)}</span>
      </div>
    </div>
  );
}

// Same accordion as the website's tournament sections (TournamentSection.tsx): open unless every game is final.
function PacketAccordion({ section, children }: { section: PacketSection; children: ReactNode }) {
  const [open, setOpen] = useState(!section.allFinished);
  const contentId = useId();
  const hasLiveGame = section.cards.some((c) => c.state === "live");

  return (
    <section className="card sbAccordion">
      <button
        type="button"
        className="sbAccordionHeader"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls={contentId}
      >
        <span className={hasLiveGame ? "sbStatusDot sbStatusDotLive" : "sbStatusDot sbStatusDotFinished"} aria-hidden="true" />
        <span className="sbAccordionTitle">
          {section.packetName} <span className="sbMuted">({section.cards.length})</span>
        </span>
        <svg
          className={open ? "sbAccordionChevron sbAccordionChevronOpen" : "sbAccordionChevron"}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          aria-hidden="true"
          focusable="false"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
        </svg>
      </button>
      {open && (
        <div id={contentId} className="liveGameGrid">
          {children}
        </div>
      )}
    </section>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="card sbCenter">
      <p className="sbMuted">{children}</p>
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

  // Dev server and Vercel preview deploys only (Vercel sets VITE_VERCEL_ENV for Vite builds): &anyday shows
  // today's games even when the tournament is not on today.
  const canIgnoreDates = import.meta.env.DEV || import.meta.env.VITE_VERCEL_ENV === "preview";
  const ignoreDates = canIgnoreDates && new URLSearchParams(window.location.search).has("anyday");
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
    <div className="shell">
      <div className="card">
        <div className="header">
          <h1 className="sbTitle">{tournament?.name ?? slug}</h1>
          {onTournamentDay && data && <p className="sbMuted">Unofficial · Updated {formatAgo(data.fetchedAtMs, nowMs)}</p>}
        </div>
      </div>

      {!tournament ? (
        <Notice>Unknown tournament.</Notice>
      ) : !onTournamentDay ? (
        <Notice>
          No live games today. <a href={`https://scibowl.live/tournaments/${encodeURIComponent(slug)}`}>Tournament page</a>
        </Notice>
      ) : !sections ? (
        <Notice>{failed ? "Couldn't load games." : "Loading…"}</Notice>
      ) : !sections.length ? (
        <Notice>No games yet today.</Notice>
      ) : (
        sections.map((section) => (
          <PacketAccordion key={section.key} section={section}>
            {section.cards.map((card) => (
              <LiveGameCard key={card.game.game_instance_id} card={card} nowMs={nowMs} timeFormatter={timeFormatter} />
            ))}
          </PacketAccordion>
        ))
      )}
    </div>
  );
}
