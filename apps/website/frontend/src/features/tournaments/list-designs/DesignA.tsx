import { Link } from "react-router-dom";
import type { ListedTournament } from "./designs";
import { formatDays, formatLevelsInWords, formatPlace, getSortDate, groupRuns, STATUS_HEADINGS } from "./designs";

function getHeading(tournament: ListedTournament): string {
  if (tournament.lifecycleStatus === "FINISHED") return getSortDate(tournament).slice(0, 4);
  return STATUS_HEADINGS[tournament.lifecycleStatus];
}

function getDateLabel({ lifecycleStatus, dates }: ListedTournament): string {
  const days = formatDays(dates.start, dates.end);
  // Finished events sit under their year, so only the others may need it spelled out.
  const year = dates.end.slice(0, 4);
  if (lifecycleStatus === "FINISHED" || year === String(new Date().getFullYear())) return days;
  return `${days}, ${year}`;
}

/** A, "Program": the names carry the page in a light serif, and the details are one plain sentence. */
export function DesignA({ tournaments }: { tournaments: ListedTournament[] }) {
  return groupRuns(tournaments, getHeading).map((group) => (
    <section key={group.key} className="tdaGroup">
      <h2 className={group.items[0].lifecycleStatus === "LIVE" ? "tdaHeading tdaHeadingLive" : "tdaHeading"}>
        {group.key}
      </h2>
      <ul className="tdaList">
        {group.items.map((tournament) => (
          <li key={tournament.slug}>
            <Link to={`/tournaments/${tournament.slug}`} className="tdaEntry">
              <span className="tdaName">{tournament.name}</span>
              <span className="tdaDate">{getDateLabel(tournament)}</span>
              <span className="tdaDetails">
                {formatPlace(tournament)}
                <span className="tdaLevels">{formatLevelsInWords(tournament.divisions)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  ));
}
