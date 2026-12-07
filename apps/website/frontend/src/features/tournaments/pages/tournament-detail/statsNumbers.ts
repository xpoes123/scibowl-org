// Parsing and formatting for numbers read from the stats CSVs (every CSV value is a string).

export function toIntOrNull(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
}

export function toInt(raw: string | undefined): number {
  return toIntOrNull(raw) ?? 0;
}

export function formatFixedNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return (0).toFixed(digits);
  return value.toFixed(digits);
}
