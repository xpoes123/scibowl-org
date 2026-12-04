import crypto from "node:crypto";

type VercelRequest = {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
};

type VercelResponse = {
  statusCode: number;
  setHeader: (name: string, value: string) => void;
  end: (body?: string) => void;
};

type SnapshotMeta = {
  tournament_slug?: string | null;
  packet_year: number;
  packet_name: string;
  team_a: string;
  team_b: string;
  game_instance_id: string;
};

// Without export_obj, the request only updates status.json (MoSS sends this when its tab is closed).
type UploadBody = {
  snapshot_meta: SnapshotMeta;
  export_obj: Record<string, unknown> | undefined;
  status: unknown;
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

const MAX_TEAM_NAME_LENGTH = 80;
const MAX_ABS_SCORE = 10_000;
const MAX_TOSSUPS = 200;

function safeFilenamePart(value: string): string {
  return value
    .trim()
    .replace(/[^a-z0-9]+/gi, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80) || "export";
}

function requireString(value: unknown, name: string): string {
  if (typeof value !== "string") throw new Error(`${name} must be a string`);
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`${name} must be non-empty`);
  return trimmed;
}

function requireNumber(value: unknown, name: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${name} must be a finite number`);
  return value;
}

function requireSnapshotMeta(value: unknown): SnapshotMeta {
  if (!value || typeof value !== "object") throw new Error("snapshot_meta must be an object");
  const rec = value as Record<string, unknown>;

  const tournamentSlugRaw = rec.tournament_slug;
  const tournament_slug =
    tournamentSlugRaw === undefined || tournamentSlugRaw === null
      ? null
      : requireString(tournamentSlugRaw, "snapshot_meta.tournament_slug");

  const packet_year = requireNumber(rec.packet_year, "snapshot_meta.packet_year");
  const packet_name = requireString(rec.packet_name, "snapshot_meta.packet_name");
  const team_a = requireString(rec.team_a, "snapshot_meta.team_a");
  const team_b = requireString(rec.team_b, "snapshot_meta.team_b");
  const game_instance_id = requireString(rec.game_instance_id, "snapshot_meta.game_instance_id");

  if (!/^[A-Za-z0-9_:-]{6,80}$/.test(game_instance_id)) {
    throw new Error("snapshot_meta.game_instance_id must match /^[A-Za-z0-9_:-]{6,80}$/");
  }
  if (!Number.isInteger(packet_year) || packet_year < 1900 || packet_year > 3000) {
    throw new Error("snapshot_meta.packet_year must be a plausible year (integer 1900..3000)");
  }

  return {
    tournament_slug,
    packet_year,
    packet_name,
    team_a,
    team_b,
    game_instance_id,
  };
}

function parseUploadBody(body: unknown): UploadBody {
  if (!body || typeof body !== "object") throw new Error("Request body must be an object");
  const rec = body as Record<string, unknown>;
  const snapshot_meta = requireSnapshotMeta(rec.snapshot_meta);
  const export_obj = rec.export_obj;
  if (export_obj === undefined && rec.status !== undefined) return { snapshot_meta, export_obj, status: rec.status };
  if (!export_obj || typeof export_obj !== "object") throw new Error("export_obj must be an object");
  return { snapshot_meta, export_obj: export_obj as Record<string, unknown>, status: rec.status };
}

function requireInteger(value: unknown, name: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer from ${min} to ${max}`);
  }
  return value;
}

function requireBoolean(value: unknown, name: string): boolean {
  if (typeof value !== "boolean") throw new Error(`${name} must be a boolean`);
  return value;
}

// game_instance_id starts with the UTC time the game was created, e.g. 20260222T193045Z_0a1b2c3.
export function startedAtFromGameInstanceId(gameInstanceId: string): string | null {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z_/.exec(gameInstanceId);
  if (!m) return null;
  const date = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function buildGameStatus(meta: SnapshotMeta, value: unknown, now: Date): GameStatus {
  if (!value || typeof value !== "object") throw new Error("status must be an object");
  const rec = value as Record<string, unknown>;

  if (!Array.isArray(rec.teams) || rec.teams.length !== 2) throw new Error("status.teams must list two teams");
  const teams = rec.teams.map((team, i) => {
    if (!team || typeof team !== "object") throw new Error(`status.teams[${i}] must be an object`);
    const teamRec = team as Record<string, unknown>;
    const name = requireString(teamRec.name, `status.teams[${i}].name`);
    if (name.length > MAX_TEAM_NAME_LENGTH) throw new Error(`status.teams[${i}].name is too long`);
    const score = requireInteger(teamRec.score, `status.teams[${i}].score`, -MAX_ABS_SCORE, MAX_ABS_SCORE);
    return { name, score };
  });

  const total_tossups = requireInteger(rec.total_tossups, "status.total_tossups", 1, MAX_TOSSUPS);
  const current_tossup = requireInteger(rec.current_tossup, "status.current_tossup", 1, total_tossups);

  return {
    format: "moss_game_status",
    version: 1,
    tournament_slug: meta.tournament_slug ?? null,
    packet_year: meta.packet_year,
    packet_name: meta.packet_name,
    game_instance_id: meta.game_instance_id,
    started_at: startedAtFromGameInstanceId(meta.game_instance_id),
    updated_at: now.toISOString(),
    teams,
    current_tossup,
    total_tossups,
    ended_early: requireBoolean(rec.ended_early, "status.ended_early"),
    finished: requireBoolean(rec.finished, "status.finished"),
    closed: rec.closed === undefined ? false : requireBoolean(rec.closed, "status.closed"),
  };
}

function sha256Hex(payload: string): string {
  return crypto.createHash("sha256").update(payload, "utf8").digest("hex");
}

function hmac(key: crypto.BinaryLike, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function toAmzDate(now: Date): string {
  // YYYYMMDDTHHMMSSZ
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const hh = String(now.getUTCHours()).padStart(2, "0");
  const mi = String(now.getUTCMinutes()).padStart(2, "0");
  const ss = String(now.getUTCSeconds()).padStart(2, "0");
  return `${yyyy}${mm}${dd}T${hh}${mi}${ss}Z`;
}

function toDateStamp(amzDate: string): string {
  return amzDate.slice(0, 8);
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function buildS3Path(bucket: string, key: string): string {
  const encodedBucket = encodeRfc3986(bucket);
  const encodedKey = key
    .split("/")
    .map((seg) => encodeRfc3986(seg))
    .join("/");
  return `/${encodedBucket}/${encodedKey}`;
}

function buildGameDirKey(meta: SnapshotMeta): string {
  const tournamentPart = safeFilenamePart(meta.tournament_slug ?? "custom");
  const packetPart = safeFilenamePart(`${meta.packet_year}_${meta.packet_name}`);
  const teamParts = [safeFilenamePart(meta.team_a), safeFilenamePart(meta.team_b)].sort((a, b) => a.localeCompare(b));
  const teamsPart = teamParts.join("__");
  const gameInstanceId = meta.game_instance_id;
  return `${tournamentPart}/${packetPart}/${teamsPart}/${gameInstanceId}`;
}

function buildSigV4Headers(args: {
  method: string;
  host: string;
  path: string;
  region: string;
  service: string;
  amzDate: string;
  payloadHash: string;
  accessKeyId: string;
  secretAccessKey: string;
  extraHeaders?: Record<string, string>;
}): Record<string, string> {
  const {
    method,
    host,
    path,
    region,
    service,
    amzDate,
    payloadHash,
    accessKeyId,
    secretAccessKey,
    extraHeaders = {},
  } = args;

  const canonicalQueryString = "";
  const headers: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    ...Object.fromEntries(Object.entries(extraHeaders).map(([k, v]) => [k.toLowerCase(), v])),
  };

  const signedHeaderNames = Object.keys(headers)
    .map((h) => h.toLowerCase())
    .sort((a, b) => a.localeCompare(b));

  const canonicalHeaders = signedHeaderNames
    .map((name) => `${name}:${String(headers[name]).trim().replace(/\s+/g, " ")}`)
    .join("\n") + "\n";

  const signedHeaders = signedHeaderNames.join(";");

  const canonicalRequest = [
    method.toUpperCase(),
    path,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const algorithm = "AWS4-HMAC-SHA256";
  const dateStamp = toDateStamp(amzDate);
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    algorithm,
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");

  const authorization = `${algorithm} Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, v])),
    authorization,
  };
}

type S3Config = { bucket: string; region: string; accessKeyId: string; secretAccessKey: string };

// Returns null on success, or the failed response's status and body.
async function s3PutJson(
  config: S3Config,
  key: string,
  payload: string,
  now: Date
): Promise<{ status: number; body: string } | null> {
  const host = `s3.${config.region}.amazonaws.com`;
  const path = buildS3Path(config.bucket, key);
  const headers = buildSigV4Headers({
    method: "PUT",
    host,
    path,
    region: config.region,
    service: "s3",
    amzDate: toAmzDate(now),
    payloadHash: sha256Hex(payload),
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
    extraHeaders: {
      "content-type": "application/json",
    },
  });

  const putRes = await fetch(`https://${host}${path}`, { method: "PUT", headers, body: payload });
  if (putRes.ok) return null;
  return { status: putRes.status, body: await putRes.text().catch(() => "") };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== "POST") {
      res.statusCode = 405;
      res.setHeader("Allow", "POST");
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ detail: "Method not allowed" }));
      return;
    }

    const bucket = process.env.MOSS_SNAPSHOTS_BUCKET || "";
    const region = process.env.AWS_REGION || "";
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID || "";
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY || "";

    if (!bucket || !region || !accessKeyId || !secretAccessKey) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ detail: "Missing required server configuration (S3 env vars)." }));
      return;
    }

    const token = (process.env.MOSS_SNAPSHOTS_UPLOAD_TOKEN || "").trim();
    if (token) {
      const rawHeader = req.headers?.authorization;
      const auth = Array.isArray(rawHeader) ? rawHeader[0] ?? "" : String(rawHeader ?? "");
      if (auth !== `Bearer ${token}`) {
        res.statusCode = 401;
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify({ detail: "Unauthorized" }));
        return;
      }
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    const { snapshot_meta, export_obj, status } = parseUploadBody(body);

    const now = new Date();
    const gameDirKey = buildGameDirKey(snapshot_meta);
    const statusKey = `${gameDirKey}/status.json`;
    const objects: { key: string; payload: string }[] = [];
    let statusError: string | null = null;

    if (!export_obj) {
      // Status-only update: there is no snapshot to protect, so a bad status is a bad request.
      objects.push({ key: statusKey, payload: JSON.stringify(buildGameStatus(snapshot_meta, status, now)) + "\n" });
    } else {
      export_obj.snapshot_meta = snapshot_meta;
      objects.push({ key: `${gameDirKey}/latest.json`, payload: JSON.stringify(export_obj, null, 2) + "\n" });
    }

    // A bad status must not cost the snapshot, which is the game's backup: skip status.json and say why.
    if (export_obj && status !== undefined) {
      try {
        const gameStatus = buildGameStatus(snapshot_meta, status, now);
        objects.push({ key: statusKey, payload: JSON.stringify(gameStatus) + "\n" });
      } catch (err) {
        statusError = err instanceof Error ? err.message : "Invalid status";
      }
    }

    const s3 = { bucket, region, accessKeyId, secretAccessKey };
    const failures = (await Promise.all(objects.map((o) => s3PutJson(s3, o.key, o.payload, now)))).filter(
      (r): r is { status: number; body: string } => r !== null
    );
    if (failures.length) {
      res.statusCode = 502;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({
        detail: "S3 putObject failed",
        status: failures[0].status,
        body: failures[0].body.slice(0, 2000),
      }));
      return;
    }

    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ ok: true, key: objects[0].key, ...(statusError ? { status_error: statusError } : {}) }));
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    res.statusCode = 400;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ detail: msg }));
  }
}
