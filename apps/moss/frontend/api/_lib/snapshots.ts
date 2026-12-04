// Layout of the snapshots bucket, which api/moss-snapshots/upload.ts writes and api/moss-status.ts reads:
// <tournament>/<year>_<packet>/<team>__<team>/<game_instance_id>/{latest,status}.json

export const SNAPSHOTS_S3_ENV = {
  bucket: "MOSS_SNAPSHOTS_BUCKET",
  region: "AWS_REGION",
  accessKeyId: "AWS_ACCESS_KEY_ID",
  secretAccessKey: "AWS_SECRET_ACCESS_KEY",
};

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
