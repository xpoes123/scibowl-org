import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler from "../api/tournament-packets";

const SLUG = "example-invitational";
const PASSWORD = "example-otter-lantern";
const PACKET = JSON.stringify({ packet: "Round 1", year: 2026, questions: [] });

// Small scrypt cost keeps the test fast; the endpoint reads the parameters from the manifest.
function passwordRecord(password: string) {
  const salt = crypto.randomBytes(16);
  const params = { n: 1024, r: 8, p: 1, dklen: 32 };
  const hash = crypto.scryptSync(password, salt, params.dklen, { N: params.n, r: params.r, p: params.p });
  return { algorithm: "scrypt", ...params, salt: salt.toString("base64"), hash: hash.toString("base64") };
}

const objects: Record<string, string> = {
  [`${SLUG}/manifest.json`]: JSON.stringify({
    format: "moss_tournament_packets",
    version: 1,
    tournament_slug: SLUG,
    packets: [
      {
        id: "Round_1",
        name: "Round 1",
        object_key: `${SLUG}/packets/Round_1.json`,
        sha256: crypto.createHash("sha256").update(PACKET).digest("hex"),
        password: passwordRecord(PASSWORD),
      },
    ],
  }),
  [`${SLUG}/packets/Round_1.json`]: PACKET,
};

async function unlock(password: string, headers: Record<string, string> = {}) {
  const res = { statusCode: 0, body: "" };
  await handler(
    { method: "POST", body: { slug: SLUG, packet_id: "Round_1", password }, headers },
    {
      get statusCode() {
        return res.statusCode;
      },
      set statusCode(v: number) {
        res.statusCode = v;
      },
      setHeader: () => {},
      end: (body) => {
        res.body = body ?? "";
      },
    }
  );
  return res;
}

describe("tournament packet unlock", () => {
  beforeEach(() => {
    vi.stubEnv("MOSS_PACKETS_BUCKET", "packets");
    vi.stubEnv("MOSS_PACKETS_AWS_REGION", "us-east-2");
    vi.stubEnv("MOSS_PACKETS_AWS_ACCESS_KEY_ID", "test");
    vi.stubEnv("MOSS_PACKETS_AWS_SECRET_ACCESS_KEY", "test");
    vi.stubGlobal("fetch", async (input: string) => {
      const key = decodeURIComponent(new URL(input).pathname.replace(/^\/packets\/?/, ""));
      return key in objects ? new Response(objects[key]) : new Response("", { status: 404 });
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("logs a wrong password with the caller's IP but never the password", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await unlock("wrong-guess-here", { "x-forwarded-for": "203.0.113.7, 10.0.0.1" });
    expect(res.statusCode).toBe(401);
    expect(warn).toHaveBeenCalledTimes(1);
    const line = String(warn.mock.calls[0][0]);
    expect(JSON.parse(line)).toEqual({
      event: "tournament_packet_unlock_failed",
      slug: SLUG,
      packet_id: "Round_1",
      ip: "203.0.113.7",
    });
    expect(line).not.toContain("wrong-guess-here");
  });

  it("does not log a correct password", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await unlock(PASSWORD);
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe(PACKET);
    expect(warn).not.toHaveBeenCalled();
  });
});
