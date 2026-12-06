import type { ReactNode } from "react";

// Shared header for the stats views (Results, Games, Rounds): a title on the left and the view's
// one control (compact search box, back link) on the right. It is always one compact control tall,
// so the table below starts at the same height in every view.
// `scope` (e.g. "Overall", "Biology") is shown after the title in parentheses.
export function StatsViewHeader({ title, scope, control }: { title: ReactNode; scope?: string; control?: ReactNode }) {
  return (
    <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <h3 className="m-0 text-sm font-semibold">
        {title}
        {scope ? ` (${scope})` : null}
      </h3>
      {/* The wrapper keeps controls that align themselves to the top (e.g. sbBuzzBackBtn) centered on the title. */}
      {control ? <div className="flex items-center">{control}</div> : null}
    </div>
  );
}
