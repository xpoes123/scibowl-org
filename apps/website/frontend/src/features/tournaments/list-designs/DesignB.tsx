import { Link } from "react-router-dom";
import type { ListedTournament } from "./designs";
import {
  formatPlace,
  getDayParts,
  getMonthName,
  getSortDate,
  groupRuns,
  LEVEL_NAMES,
  sortLevels,
  STATUS_HEADINGS,
} from "./designs";

function Row({ tournament }: { tournament: ListedTournament }) {
  const { start, end } = tournament.dates;
  const parts = getDayParts(start, end);

  return (
    <Link to={`/tournaments/${tournament.slug}`} className="tdbRow">
      {"range" in parts ? (
        <span className="tdbDate tdbDateRange">
          <span>{parts.range[0]}{"\u2013"}</span>
          <span>{parts.range[1]}</span>
        </span>
      ) : (
        <span className="tdbDate">
          <span className="tdbDay">{parts.day}</span> <span className="tdbWeekday">{parts.note}</span>
        </span>
      )}
      <span className="tdbName">{tournament.name}</span>
      <span className="tdbPlace">{formatPlace(tournament)}</span>
      <span className="tdbLevels">
        {sortLevels(tournament.divisions).map((level) => (
          <abbr key={level} title={LEVEL_NAMES[level]} className={`tdbLevel tdbLevel${level}`}>
            {level === "OPEN" ? "Open" : level}
          </abbr>
        ))}
      </span>
    </Link>
  );
}

/** B, "Calendar": days lead, months run down the side, and each level keeps its own column. */
export function DesignB({ tournaments }: { tournaments: ListedTournament[] }) {
  return groupRuns(tournaments, (t) => t.lifecycleStatus).map((section) => (
    <section key={section.key} className="tdbSection">
      <h2 className={`tdbStatus tdbStatus${section.key}`}>{STATUS_HEADINGS[section.items[0].lifecycleStatus]}</h2>
      {groupRuns(section.items, (t) => getSortDate(t).slice(0, 7)).map((group) => (
        <div key={group.key} className="tdbMonth">
          <h3 className="tdbMonthName">
            {getMonthName(getSortDate(group.items[0]))} <span className="tdbYear">{group.key.slice(0, 4)}</span>
          </h3>
          <ul>
            {group.items.map((tournament) => (
              <li key={tournament.slug}>
                <Row tournament={tournament} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  ));
}
