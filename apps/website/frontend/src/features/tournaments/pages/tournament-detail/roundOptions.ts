import { formatPacketOrRoundLabel } from "./statsText";

// `label` is what the tab shows; `fullLabel` is the round's full name (for screen readers and tooltips).
export type RoundOption = { value: string; label: string; fullLabel: string };

function toIntOrNull(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
}

// Rounds that have at least one game, in round order, then "Unassigned" if any game has no round.
// Values match the statsRound URL param: the round number, or "_unassigned".
export function buildRoundOptions(games: Array<Record<string, string>> | null, rounds: Array<Record<string, string>> | null): RoundOption[] {
  const meta = new Map<number, { round_name: string; packet_name: string }>();
  for (const r of rounds ?? []) {
    const roundNumber = toIntOrNull(r.round_number);
    if (roundNumber === null) continue;
    meta.set(roundNumber, { round_name: r.round_name ?? "", packet_name: r.packet_name ?? "" });
  }

  const played = new Set<number>();
  let hasUnassigned = false;
  for (const g of games ?? []) {
    const roundNumber = toIntOrNull(g.round_number);
    if (roundNumber === null) hasUnassigned = true;
    else played.add(roundNumber);
  }

  const out: RoundOption[] = Array.from(played)
    .sort((a, b) => a - b)
    .map((roundNumber) => {
      const m = meta.get(roundNumber);
      const label = formatPacketOrRoundLabel(roundNumber, m?.round_name ?? "", m?.packet_name ?? "");
      return { value: String(roundNumber), label, fullLabel: label };
    });
  if (hasUnassigned) out.push({ value: "_unassigned", label: "Unassigned", fullLabel: "Unassigned" });
  return out;
}

// When every round is "<same name> <number>" (e.g. "Double Elimination 1" … "Double Elimination 9"),
// returns that name and options labeled by number only, so the row fits without scrolling.
// Otherwise returns the options unchanged and no prefix.
export function compactRoundOptions(options: RoundOption[]): { prefix: string | null; options: RoundOption[] } {
  const numbered = options.filter((o) => o.value !== "_unassigned");
  const parts = numbered.map((o) => o.fullLabel.match(/^(.*\S)\s+(\d+)$/));
  const prefixes = new Set(parts.map((p) => p?.[1].toLowerCase()));
  if (numbered.length < 2 || parts.some((p) => !p) || prefixes.size !== 1) return { prefix: null, options };

  const shortLabel = new Map(numbered.map((o, i) => [o.value, parts[i]![2]]));
  return {
    prefix: parts[0]![1],
    options: options.map((o) => ({ ...o, label: shortLabel.get(o.value) ?? o.label })),
  };
}
