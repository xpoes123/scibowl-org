import { formatPacketOrRoundLabel } from "./statsText";

// `label` is what the tab shows (the round number); `fullLabel` is the round's full name,
// e.g. "Round 6: Double Elimination 1" (for screen readers, tooltips and the section heading).
export type RoundOption = { value: string; label: string; fullLabel: string };

function toIntOrNull(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
}

function fullRoundLabel(roundNumber: number, name: string): string {
  const numbered = `Round ${roundNumber}`;
  return name.toLowerCase() === numbered.toLowerCase() ? numbered : `${numbered}: ${name}`;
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
      const name = formatPacketOrRoundLabel(roundNumber, m?.round_name ?? "", m?.packet_name ?? "");
      return { value: String(roundNumber), label: String(roundNumber), fullLabel: fullRoundLabel(roundNumber, name) };
    });
  if (hasUnassigned) out.push({ value: "_unassigned", label: "Unassigned", fullLabel: "Unassigned" });
  return out;
}
