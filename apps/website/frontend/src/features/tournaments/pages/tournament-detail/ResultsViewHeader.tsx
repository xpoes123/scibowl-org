import type { ReactNode } from "react";

// Shared header for the Results views (team/individual standings, team/player detail): a title on the
// left and the view's one control (search box, back link) on the right. It is always one control tall,
// so the table below starts at the same height in every view.
export function ResultsViewHeader({ title, control }: { title: ReactNode; control?: ReactNode }) {
  return (
    <div className="flex min-h-[var(--sb-control-height)] flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <h3 className="m-0 text-sm font-semibold">{title}</h3>
      {control}
    </div>
  );
}
