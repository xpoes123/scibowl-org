import { Link, useSearchParams } from "react-router-dom";
import "./typeSwitcher.css";
import type { TypeOption } from "./typeOptions";

const OPTIONS: Array<{ option: TypeOption | null; label: string }> = [
  { option: null, label: "Current" },
  { option: "1", label: "1" },
  { option: "2", label: "2" },
  { option: "3", label: "3" },
];

/** Temporary bar for comparing the type options. It sits in the page flow so it never covers the list. */
export function TypeSwitcher({ active }: { active: TypeOption | null }) {
  const [searchParams] = useSearchParams();

  const getSearch = (option: TypeOption | null) => {
    const next = new URLSearchParams(searchParams);
    if (option) next.set("design", option);
    else next.delete("design");
    return next.toString();
  };

  return (
    <nav className="ttSwitcher" aria-label="Compare list type">
      <span className="ttSwitcherLabel">Type</span>
      {OPTIONS.map(({ option, label }) => (
        <Link
          key={label}
          to={{ search: getSearch(option) }}
          className="ttSwitcherLink"
          aria-current={option === active ? "true" : undefined}
          aria-label={option ? `Type option ${label}` : "Current type"}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
