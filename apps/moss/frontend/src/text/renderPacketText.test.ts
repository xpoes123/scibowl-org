import { describe, expect, it } from "vitest";
import { splitRichParts } from "./renderPacketText";

describe("splitRichParts inline math", () => {
  it("parses $...$ math", () => {
    expect(splitRichParts("Let $x^2$ be")).toEqual([
      { kind: "text", content: "Let " },
      { kind: "math", latex: "x^2" },
      { kind: "text", content: " be" },
    ]);
  });

  it("parses \\(...\\) math", () => {
    expect(splitRichParts("altitude of \\(3R\\) above")).toEqual([
      { kind: "text", content: "altitude of " },
      { kind: "math", latex: "3R" },
      { kind: "text", content: " above" },
    ]);
  });

  it("keeps nested parentheses inside \\(...\\) math", () => {
    expect(splitRichParts("\\((A \\lor B) \\land C\\)?")).toEqual([
      { kind: "math", latex: "(A \\lor B) \\land C" },
      { kind: "text", content: "?" },
    ]);
  });

  it("leaves an unclosed \\( as text", () => {
    expect(splitRichParts("a \\( b")).toEqual([{ kind: "text", content: "a \\( b" }]);
  });
});
