import { s3ConfigFromEnv, s3Fetch, type S3Config } from "./_lib/s3.js";
import { gameCreatedAt, safeFilenamePart, SNAPSHOTS_S3_ENV, type GameStatus, type LiveGame } from "./_lib/snapshots.js";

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

async function s3Get(config: S3Config, key: string, query: Record<string, string> = {}): Promise<string | null> {
  const response = await s3Fetch(config, "GET", key, { query });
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

// When the game whose status.json this is was created, or null for any other key (such as a snapshot).
export function gameCreatedAtFromStatusKey(key: string): Date | null {
  const parts = key.split("/");
  if (parts.length !== 5 || parts[4] !== "status.json") return null;
  return gameCreatedAt(parts[3]);
}

// Picks the fields the page shows; anything else in the file is dropped. Only upload.ts writes status.json and it
// checks every field, so only the format is checked here. Returns null for any other file.
export function pickLiveGame(value: unknown): LiveGame | null {
  const status = value as GameStatus | null;
  if (status?.format !== "moss_game_status" || status.version !== 1) return null;
  return {
    packet_year: status.packet_year,
    packet_name: status.packet_name,
    game_instance_id: status.game_instance_id,
    started_at: status.started_at,
    updated_at: status.updated_at,
    teams: status.teams.map(({ name, score }) => ({ name, score })),
    current_tossup: status.current_tossup,
    total_tossups: status.total_tossups,
    ended_early: status.ended_early,
    finished: status.finished,
    closed: status.closed,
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
  const config = s3ConfigFromEnv(SNAPSHOTS_S3_ENV);
  if (!config) throw new HttpError(500, "Missing required server configuration (S3 env vars).");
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
