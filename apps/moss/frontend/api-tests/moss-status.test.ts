import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler, { gameCreatedAtFromStatusKey, pickLiveGame, resolveSince } from "../api/moss-status";

function statusFile(overrides: Record<string, unknown> = {}) {
  return {
    format: "moss_game_status",
    version: 1,
    tournament_slug: "example-invitational",
    packet_year: 2026,
    packet_name: "Round 3",
    game_instance_id: "20261205T183045Z_0a1b2c3",
    started_at: "2026-12-05T18:30:45.000Z",
    updated_at: "2026-12-05T19:00:00.000Z",
    teams: [
      { name: "Lowell A", score: 112 },
      { name: "Monta Vista B", score: 86 },
    ],
    current_tossup: 17,
    total_tossups: 25,
    ended_early: false,
    finished: false,
    ...overrides,
  };
}

describe("pickLiveGame", () => {
  it("keeps only the fields the page shows", () => {
    const game = pickLiveGame(statusFile({ question: "What organelle makes ATP?" }));
    expect(JSON.stringify(game)).not.toContain("organelle");
    expect(game?.teams).toEqual([
      { name: "Lowell A", score: 112 },
      { name: "Monta Vista B", score: 86 },
    ]);
  });

  it("passes the closed flag through, reading files without it as not closed", () => {
    expect(pickLiveGame(statusFile({ closed: true }))?.closed).toBe(true);
    expect(pickLiveGame(statusFile())?.closed).toBe(false);
    expect(pickLiveGame(statusFile({ closed: "yes" }))).toBeNull();
  });

  it("rejects files that are not game statuses", () => {
    expect(pickLiveGame({ format: "moss_scoresheet", version: 3 })).toBeNull();
    expect(pickLiveGame(statusFile({ teams: [{ name: "Lowell A", score: "112" }, { name: "B", score: 0 }] }))).toBeNull();
    expect(pickLiveGame(statusFile({ current_tossup: "17" }))).toBeNull();
  });
});

describe("gameCreatedAtFromStatusKey", () => {
  it("reads the creation time from the game folder", () => {
    expect(
      gameCreatedAtFromStatusKey("example_invitational/2026_Round_3/Lowell_A__Monta_Vista_B/20261205T183045Z_0a1b2c3/status.json")
        ?.toISOString()
    ).toBe("2026-12-05T18:30:45.000Z");
  });

  it("ignores snapshots and keys of another shape", () => {
    expect(gameCreatedAtFromStatusKey("t/p/teams/20261205T183045Z_0a1b2c3/latest.json")).toBeNull();
    expect(gameCreatedAtFromStatusKey("t/p/teams/legacy-id/status.json")).toBeNull();
  });
});

describe("resolveSince", () => {
  const now = new Date("2026-12-05T20:00:00.000Z");

  it("uses the requested time inside the window", () => {
    expect(resolveSince("2026-12-05T08:00:00.000Z", now).toISOString()).toBe("2026-12-05T08:00:00.000Z");
  });

  it("clamps to the last 36 hours", () => {
    expect(resolveSince("2020-01-01T00:00:00.000Z", now).toISOString()).toBe("2026-12-04T08:00:00.000Z");
    expect(resolveSince(undefined, now).toISOString()).toBe("2026-12-04T08:00:00.000Z");
    expect(resolveSince("not a date", now).toISOString()).toBe("2026-12-04T08:00:00.000Z");
  });
});

describe("handler", () => {
  const QUESTION_TEXT = "Which organelle is the site of oxidative phosphorylation";
  const todayGame = "example_invitational/2026_Round_3/Lowell_A__Monta_Vista_B/20261205T183045Z_0a1b2c3";
  const oldGame = "example_invitational/2026_Round_1/Lowell_A__Saratoga_A/20261101T170000Z_zzzzzzz";
  const objects: Record<string, string> = {
    [`${todayGame}/latest.json`]: JSON.stringify({ packet: { questions: [{ text: QUESTION_TEXT }] } }),
    [`${todayGame}/status.json`]: JSON.stringify(statusFile()),
    [`${oldGame}/latest.json`]: JSON.stringify({ packet: { questions: [{ text: QUESTION_TEXT }] } }),
    [`${oldGame}/status.json`]: JSON.stringify(statusFile({ game_instance_id: "20261101T170000Z_zzzzzzz" })),
  };
  const requestedKeys: string[] = [];

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-05T20:00:00.000Z"), toFake: ["Date"] });
    vi.stubEnv("MOSS_SNAPSHOTS_BUCKET", "snapshots");
    vi.stubEnv("AWS_REGION", "us-west-1");
    vi.stubEnv("AWS_ACCESS_KEY_ID", "test");
    vi.stubEnv("AWS_SECRET_ACCESS_KEY", "test");
    requestedKeys.length = 0;
    vi.stubGlobal("fetch", async (input: string) => {
      const url = new URL(input);
      const key = decodeURIComponent(url.pathname.replace(/^\/snapshots\/?/, ""));
      if (!key) {
        const prefix = url.searchParams.get("prefix") ?? "";
        const keys = Object.keys(objects).filter((k) => k.startsWith(prefix));
        return new Response(`<ListBucketResult>${keys.map((k) => `<Contents><Key>${k}</Key></Contents>`).join("")}<IsTruncated>false</IsTruncated></ListBucketResult>`);
      }
      requestedKeys.push(key);
      return key in objects ? new Response(objects[key]) : new Response("", { status: 404 });
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  async function get(query: Record<string, string>) {
    const res = { statusCode: 0, headers: {} as Record<string, string>, body: "" };
    await handler(
      { method: "GET", query },
      {
        get statusCode() {
          return res.statusCode;
        },
        set statusCode(v: number) {
          res.statusCode = v;
        },
        setHeader: (name, value) => {
          res.headers[name.toLowerCase()] = value;
        },
        end: (body) => {
          res.body = body ?? "";
        },
      }
    );
    return res;
  }

  it("returns today's games from status.json only, never reading snapshots", async () => {
    const res = await get({ slug: "example-invitational", since: "2026-12-05T08:00:00.000Z" });
    expect(res.statusCode).toBe(200);
    expect(res.body).not.toContain("organelle");
    expect(requestedKeys).toEqual([`${todayGame}/status.json`]);
    const body = JSON.parse(res.body);
    expect(body.games.map((g: { game_instance_id: string }) => g.game_instance_id)).toEqual(["20261205T183045Z_0a1b2c3"]);
    expect(res.headers["cache-control"]).toContain("s-maxage=10");
  });

  it("reports S3's error code when S3 refuses", async () => {
    vi.stubGlobal("fetch", async () =>
      new Response("<Error><Code>AccessDenied</Code><Message>Access Denied</Message></Error>", { status: 403 })
    );
    const res = await get({ slug: "example-invitational" });
    expect(res.statusCode).toBe(502);
    expect(JSON.parse(res.body).detail).toBe("S3 request failed (403 AccessDenied)");
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("rejects a bad slug", async () => {
    const res = await get({ slug: "../etc" });
    expect(res.statusCode).toBe(400);
  });
});
