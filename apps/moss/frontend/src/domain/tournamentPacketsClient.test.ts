import { afterEach, describe, expect, it, vi } from "vitest";
import { unlockTournamentPacket } from "./tournamentPacketsClient";

function stubFetch(status: number, body: string, contentType: string) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(body, { status, headers: { "Content-Type": contentType } })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("unlockTournamentPacket", () => {
  it("returns the packet text on success", async () => {
    stubFetch(200, '{"packet":"Round 1"}', "application/json");
    await expect(unlockTournamentPacket("example-invitational", "Round_1", "pw")).resolves.toBe('{"packet":"Round 1"}');
  });

  it("explains a rate-limited request instead of reporting MoSS as not deployed", async () => {
    stubFetch(429, "<html>Too Many Requests</html>", "text/html");
    await expect(unlockTournamentPacket("example-invitational", "Round_1", "pw")).rejects.toThrow(
      "Too many unlock attempts. Wait a minute and try again.",
    );
  });

  it("passes the server's message through for a wrong password", async () => {
    stubFetch(401, '{"detail":"Incorrect password."}', "application/json");
    await expect(unlockTournamentPacket("example-invitational", "Round_1", "pw")).rejects.toThrow("Incorrect password.");
  });
});
