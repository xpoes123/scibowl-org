import { GlobeAltIcon, MapPinIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router-dom";
import type { ListedTournament } from "./designs";
import {
  formatCountdown,
  formatDays,
  formatPlace,
  groupRuns,
  LEVEL_NAMES,
  sortLevels,
  STATUS_HEADINGS,
} from "./designs";

function Card({ tournament }: { tournament: ListedTournament }) {
  const { lifecycleStatus, dates } = tournament;
  const PlaceIcon = tournament.location ? MapPinIcon : GlobeAltIcon;

  return (
    <Link to={`/tournaments/${tournament.slug}`} className={`tdcCard tdcCard${lifecycleStatus}`}>
      <span className="tdcTop">
        <span>
          {formatDays(dates.start, dates.end)}, {dates.end.slice(0, 4)}
        </span>
        {lifecycleStatus === "UPCOMING" && <span className="tdcCountdown">{formatCountdown(dates.start)}</span>}
      </span>
      <span className="tdcName">{tournament.name}</span>
      <span className="tdcBottom">
        <span className="tdcPlace">
          <PlaceIcon className="tdIcon" aria-hidden="true" />
          {formatPlace(tournament)}
        </span>
        <span className="tdcLevels">
          {sortLevels(tournament.divisions).map((level) => (
            <abbr key={level} title={LEVEL_NAMES[level]} className={`tdcLevel tdcLevel${level}`}>
              {level === "OPEN" ? "Open" : level}
            </abbr>
          ))}
        </span>
      </span>
    </Link>
  );
}

/** C, "Cards": what is on or coming up gets large cards; finished tournaments step back into a compact grid. */
export function DesignC({ tournaments }: { tournaments: ListedTournament[] }) {
  return groupRuns(tournaments, (t) => t.lifecycleStatus).map((section) => (
    <section key={section.key} className="tdcSection">
      <h2 className="tdcHeading">{STATUS_HEADINGS[section.items[0].lifecycleStatus]}</h2>
      <ul className={`tdcGrid tdcGrid${section.key}`}>
        {section.items.map((tournament) => (
          <li key={tournament.slug}>
            <Card tournament={tournament} />
          </li>
        ))}
      </ul>
    </section>
  ));
}
