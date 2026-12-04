import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler, { buildGameStatus, startedAtFromGameInstanceId } from "../api/moss-snapshots/upload";

const meta = {
  tournament_slug: "example-invitational",
  packet_year: 2026,
  packet_name: "Round 3",
  team_a: "Lowell A",
  team_b: "Monta Vista B",
  game_instance_id: "20261205T183045Z_0a1b2c3",
};

const now = new Date("2026-12-05T19:00:00.000Z");

function validStatus() {
  return {
    teams: [
      { name: "Monta Vista B", score: 86 },
      { name: "Lowell A", score: 112 },
    ],
    current_tossup: 17,
    total_tossups: 25,
    ended_early: false,
    finished: false,
  };
}

describe("buildGameStatus", () => {
  it("builds the status record from the snapshot meta and the client's status", () => {
    expect(buildGameStatus(meta, validStatus(), now)).toEqual({
      format: "moss_game_status",
      version: 1,
      tournament_slug: "example-invitational",
      packet_year: 2026,
      packet_name: "Round 3",
      game_instance_id: "20261205T183045Z_0a1b2c3",
      started_at: "2026-12-05T18:30:45.000Z",
      updated_at: "2026-12-05T19:00:00.000Z",
      teams: [
        { name: "Monta Vista B", score: 86 },
        { name: "Lowell A", score: 112 },
      ],
      current_tossup: 17,
      total_tossups: 25,
      ended_early: false,
      finished: false,
      closed: false,
    });
  });

  it("records that MoSS was closed without the end-of-game export", () => {
    expect(buildGameStatus(meta, { ...validStatus(), closed: true }, now).closed).toBe(true);
  });

  it("drops fields it does not know, so packet text sent alongside never reaches status.json", () => {
    const leaky = {
      ...validStatus(),
      question: "What organelle is the site of oxidative phosphorylation?",
      teams: validStatus().teams.map((t) => ({ ...t, buzz_token: "organelle" })),
    };
    const json = JSON.stringify(buildGameStatus(meta, leaky, now));
    expect(json).not.toContain("organelle");
  });

  it.each([
    ["one team", { teams: [{ name: "Lowell A", score: 0 }] }],
    ["a non-integer score", { teams: [{ name: "Lowell A", score: 1.5 }, { name: "Monta Vista B", score: 0 }] }],
    ["an empty team name", { teams: [{ name: " ", score: 0 }, { name: "Monta Vista B", score: 0 }] }],
    ["a team name that is too long", { teams: [{ name: "x".repeat(81), score: 0 }, { name: "B", score: 0 }] }],
    ["a tossup past the end", { current_tossup: 26 }],
    ["tossup zero", { current_tossup: 0 }],
    ["a string flag", { finished: "yes" }],
    ["a string closed flag", { closed: "yes" }],
  ])("rejects %s", (_label, override) => {
    expect(() => buildGameStatus(meta, { ...validStatus(), ...override }, now)).toThrow();
  });
});

describe("startedAtFromGameInstanceId", () => {
  it("reads the UTC time at the start of the id", () => {
    expect(startedAtFromGameInstanceId("20260222T193045Z_abc1234")).toBe("2026-02-22T19:30:45.000Z");
  });

  it("returns null for ids without a timestamp", () => {
    expect(startedAtFromGameInstanceId("custom_game_id")).toBeNull();
  });
});

describe("handler", () => {
  const puts: string[] = [];

  beforeEach(() => {
    vi.stubEnv("MOSS_SNAPSHOTS_BUCKET", "snapshots");
    vi.stubEnv("AWS_REGION", "us-west-1");
    vi.stubEnv("AWS_ACCESS_KEY_ID", "test");
    vi.stubEnv("AWS_SECRET_ACCESS_KEY", "test");
    vi.stubEnv("MOSS_SNAPSHOTS_UPLOAD_TOKEN", "");
    puts.length = 0;
    vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
      if (init?.method === "PUT") puts.push(decodeURIComponent(new URL(input).pathname));
      return new Response("", { status: 200 });
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  async function post(body: unknown) {
    const res = { statusCode: 0, body: "" };
    await handler(
      { method: "POST", headers: {}, body },
      {
        get statusCode() {
          return res.statusCode;
        },
        set statusCode(v: number) {
          res.statusCode = v;
        },
        setHeader: () => {},
        end: (b) => {
          res.body = b ?? "";
        },
      }
    );
    return res;
  }

  const dir = "/snapshots/example_invitational/2026_Round_3/Lowell_A__Monta_Vista_B/20261205T183045Z_0a1b2c3";

  it("saves the snapshot and its status", async () => {
    const res = await post({ snapshot_meta: meta, export_obj: { format: "moss_scoresheet" }, status: validStatus() });
    expect(res.statusCode).toBe(200);
    expect(puts.sort()).toEqual([`${dir}/latest.json`, `${dir}/status.json`]);
  });

  it("updates only status.json when there is no snapshot", async () => {
    const res = await post({ snapshot_meta: meta, status: { ...validStatus(), closed: true } });
    expect(res.statusCode).toBe(200);
    expect(puts).toEqual([`${dir}/status.json`]);
  });

  it("rejects a status-only update with a bad status and writes nothing", async () => {
    const res = await post({ snapshot_meta: meta, status: { ...validStatus(), current_tossup: 99 } });
    expect(res.statusCode).toBe(400);
    expect(puts).toEqual([]);
  });

  it("still requires a snapshot or a status", async () => {
    const res = await post({ snapshot_meta: meta });
    expect(res.statusCode).toBe(400);
  });
});
