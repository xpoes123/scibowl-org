import { Link, useSearchParams } from "react-router-dom";
import "./designSwitcher.css";
import type { ListDesign } from "./designs";

const OPTIONS: Array<{ design: ListDesign | null; label: string }> = [
  { design: null, label: "Current" },
  { design: "a", label: "A" },
  { design: "b", label: "B" },
  { design: "c", label: "C" },
];

/** Temporary bar for comparing the designs. It sits in the page flow so it never covers the list. */
export function DesignSwitcher({ active }: { active: ListDesign | null }) {
  const [searchParams] = useSearchParams();

  const getSearch = (design: ListDesign | null) => {
    const next = new URLSearchParams(searchParams);
    if (design) next.set("design", design);
    else next.delete("design");
    return next.toString();
  };

  return (
    <nav className="tdSwitcher" aria-label="Compare list designs">
      <span className="tdSwitcherLabel">Design</span>
      {OPTIONS.map(({ design, label }) => (
        <Link
          key={label}
          to={{ search: getSearch(design) }}
          className="tdSwitcherLink"
          aria-current={design === active ? "true" : undefined}
          aria-label={design ? `Design ${label}` : "Current design"}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
