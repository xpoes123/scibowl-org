// Layout of the snapshots bucket, which api/moss-snapshots/upload.ts writes and api/moss-status.ts reads:
// <tournament>/<year>_<packet>/<team>__<team>/<game_instance_id>/{latest,status}.json

export const SNAPSHOTS_S3_ENV = {
  bucket: "MOSS_SNAPSHOTS_BUCKET",
  region: "AWS_REGION",
  accessKeyId: "AWS_ACCESS_KEY_ID",
  secretAccessKey: "AWS_SECRET_ACCESS_KEY",
};

// Saved next to each snapshot as status.json and read by /api/moss-status. It is built field by field from
// numbers, booleans and team names so that it can never carry packet text.
export type GameStatus = {
  format: "moss_game_status";
  version: 1;
  tournament_slug: string | null;
  packet_year: number;
  packet_name: string;
  game_instance_id: string;
  started_at: string | null;
  updated_at: string;
  teams: { name: string; score: number }[];
  current_tossup: number;
  total_tossups: number;
  ended_early: boolean;
  finished: boolean;
  // MoSS was closed without the end-of-game export.
  closed: boolean;
};

// A game as /api/moss-status returns it to the live status page.
export type LiveGame = Omit<GameStatus, "format" | "version" | "tournament_slug">;

// Names each folder in a snapshot's key.
export function safeFilenamePart(value: string): string {
  return value
    .trim()
    .replace(/[^a-z0-9]+/gi, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80) || "export";
}

// game_instance_id starts with the UTC time the game was created, e.g. 20260222T193045Z_0a1b2c3.
export function gameCreatedAt(gameInstanceId: string): Date | null {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z_/.exec(gameInstanceId);
  if (!m) return null;
  const date = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}
