import crypto from "node:crypto";

// Live status of a tournament's games, for the MoSS live status page.
//
//   GET /api/moss-status?slug=<tournament slug>&since=<ISO time>
//     -> { format: "moss_live_status", version: 1, tournament_slug, since, generated_at, games: [...] }
//
// Reads only the status.json files that api/moss-snapshots/upload.ts writes next to each snapshot, never the
// snapshots themselves (which embed the packet). Each game is picked field by field again before it is returned.
// Only games created at or after `since` are read; `since` is clamped to the last MAX_WINDOW_HOURS hours.

type VercelRequest = {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
};

type VercelResponse = {
  statusCode: number;
  setHeader: (name: string, value: string) => void;
  end: (body?: string) => void;
};

type S3Config = {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
};

export type LiveGame = {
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
  closed: boolean;
};

class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const MAX_WINDOW_HOURS = 36;
const MAX_GAMES = 400;
const FETCH_CONCURRENCY = 16;

function sha256Hex(payload: string): string {
  return crypto.createHash("sha256").update(payload, "utf8").digest("hex");
}

function hmac(key: crypto.BinaryLike, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function toAmzDate(now: Date): string {
  return now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

// Must match safeFilenamePart in api/moss-snapshots/upload.ts, which names each tournament's folder.
function safeFilenamePart(value: string): string {
  return value
    .trim()
    .replace(/[^a-z0-9]+/gi, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80) || "export";
}

async function s3Get(config: S3Config, key: string, query: Record<string, string> = {}): Promise<string | null> {
  const host = `s3.${config.region}.amazonaws.com`;
  const encodedKey = key
    .split("/")
    .map((seg) => encodeRfc3986(seg))
    .join("/");
  const path = `/${encodeRfc3986(config.bucket)}${key ? `/${encodedKey}` : ""}`;
  const canonicalQuery = Object.keys(query)
    .sort()
    .map((k) => `${encodeRfc3986(k)}=${encodeRfc3986(query[k])}`)
    .join("&");

  const amzDate = toAmzDate(new Date());
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex("");
  const headers: Record<string, string> = { host, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate };
  const signedHeaderNames = Object.keys(headers).sort();
  const canonicalHeaders = signedHeaderNames.map((name) => `${name}:${headers[name]}`).join("\n") + "\n";
  const signedHeaders = signedHeaderNames.join(";");
  const canonicalRequest = ["GET", path, canonicalQuery, canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, sha256Hex(canonicalRequest)].join("\n");
  const kSigning = hmac(hmac(hmac(hmac(`AWS4${config.secretAccessKey}`, dateStamp), config.region), "s3"), "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");

  const response = await fetch(`https://${host}${path}${canonicalQuery ? `?${canonicalQuery}` : ""}`, {
    headers: {
      ...headers,
      authorization: `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  });
  if (response.status === 404) return null;
  if (!response.ok) {
    // S3's error code (e.g. AccessDenied vs SignatureDoesNotMatch) tells a permissions problem from a signing one.
    const code = /<Code>([A-Za-z]{1,64})<\/Code>/.exec(await response.text().catch(() => ""))?.[1];
    throw new HttpError(502, `S3 request failed (${response.status}${code ? ` ${code}` : ""})`);
  }
  return await response.text();
}

function xmlUnescape(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

async function listKeys(config: S3Config, prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let continuationToken: string | null = null;
  do {
    const query: Record<string, string> = { "list-type": "2", prefix };
    if (continuationToken) query["continuation-token"] = continuationToken;
    const xml = (await s3Get(config, "", query)) ?? "";
    for (const m of xml.matchAll(/<Key>([^<]*)<\/Key>/g)) keys.push(xmlUnescape(m[1]));
    const next = /<NextContinuationToken>([^<]*)<\/NextContinuationToken>/.exec(xml);
    continuationToken = /<IsTruncated>true<\/IsTruncated>/.test(xml) && next ? xmlUnescape(next[1]) : null;
  } while (continuationToken);
  return keys;
}

// Keys look like <tournament>/<packet>/<teams>/<game_instance_id>/status.json, and the game id starts with the
// UTC time the game was created (20261205T183045Z_0a1b2c3).
export function gameCreatedAtFromStatusKey(key: string): Date | null {
  const parts = key.split("/");
  if (parts.length !== 5 || parts[4] !== "status.json") return null;
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z_/.exec(parts[3]);
  if (!m) return null;
  const date = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function isInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

// Picks the fields the page shows; anything else in the file is dropped. Returns null for a malformed file.
export function pickLiveGame(value: unknown): LiveGame | null {
  if (!value || typeof value !== "object") return null;
  const rec = value as Record<string, unknown>;
  if (rec.format !== "moss_game_status" || rec.version !== 1) return null;
  if (!Array.isArray(rec.teams) || rec.teams.length !== 2) return null;

  const teams: LiveGame["teams"] = [];
  for (const team of rec.teams as unknown[]) {
    const t = (team ?? {}) as Record<string, unknown>;
    if (!isString(t.name) || !isInteger(t.score)) return null;
    teams.push({ name: t.name.slice(0, 80), score: t.score });
  }

  if (!isInteger(rec.packet_year) || !isString(rec.packet_name) || !isString(rec.game_instance_id)) return null;
  if (!isString(rec.updated_at) || !(rec.started_at === null || isString(rec.started_at))) return null;
  if (!isInteger(rec.current_tossup) || !isInteger(rec.total_tossups)) return null;
  if (typeof rec.ended_early !== "boolean" || typeof rec.finished !== "boolean") return null;
  // Files written before `closed` existed do not have it.
  if (rec.closed !== undefined && typeof rec.closed !== "boolean") return null;

  return {
    packet_year: rec.packet_year,
    packet_name: rec.packet_name.slice(0, 200),
    game_instance_id: rec.game_instance_id.slice(0, 80),
    started_at: rec.started_at,
    updated_at: rec.updated_at,
    teams,
    current_tossup: rec.current_tossup,
    total_tossups: rec.total_tossups,
    ended_early: rec.ended_early,
    finished: rec.finished,
    closed: rec.closed === true,
  };
}

export function resolveSince(raw: string | undefined, now: Date): Date {
  const earliest = new Date(now.getTime() - MAX_WINDOW_HOURS * 3_600_000);
  const parsed = raw ? new Date(raw) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) return earliest;
  if (parsed < earliest) return earliest;
  return parsed > now ? now : parsed;
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function readS3Config(): S3Config {
  const config = {
    bucket: process.env.MOSS_SNAPSHOTS_BUCKET || "",
    region: process.env.AWS_REGION || "",
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
  };
  if (!config.bucket || !config.region || !config.accessKeyId || !config.secretAccessKey) {
    throw new HttpError(500, "Missing required server configuration (S3 env vars).");
  }
  return config;
}

function firstQueryValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  try {
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      throw new HttpError(405, "Method not allowed");
    }
    const slug = firstQueryValue(req.query?.slug);
    if (!slug || !SLUG_RE.test(slug)) throw new HttpError(400, "Invalid tournament slug.");

    const config = readS3Config();
    const now = new Date();
    const since = resolveSince(firstQueryValue(req.query?.since), now);

    const statusKeys = (await listKeys(config, `${safeFilenamePart(slug)}/`))
      .filter((key) => {
        const createdAt = gameCreatedAtFromStatusKey(key);
        return createdAt !== null && createdAt >= since;
      })
      .sort()
      .slice(-MAX_GAMES);

    const games = (
      await mapWithConcurrency(statusKeys, FETCH_CONCURRENCY, async (key) => {
        const text = await s3Get(config, key);
        if (text === null) return null;
        try {
          return pickLiveGame(JSON.parse(text));
        } catch {
          return null;
        }
      })
    ).filter((g): g is LiveGame => g !== null);

    // Shared by every viewer for a few seconds, so many open pages cost one S3 read per interval.
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=10, stale-while-revalidate=20");
    res.statusCode = 200;
    res.end(JSON.stringify({
      format: "moss_live_status",
      version: 1,
      tournament_slug: slug,
      since: since.toISOString(),
      generated_at: now.toISOString(),
      games,
    }));
  } catch (err) {
    res.setHeader("Cache-Control", "no-store");
    const status = err instanceof HttpError ? err.status : 500;
    const detail = err instanceof HttpError ? err.message : "Unexpected server error";
    res.statusCode = status;
    res.end(JSON.stringify({ detail }));
  }
}
