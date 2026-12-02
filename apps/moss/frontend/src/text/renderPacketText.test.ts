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

describe("splitRichParts line breaks", () => {
  it("turns a newline into a break and trims whitespace around it", () => {
    expect(splitRichParts("Order these: \n1) Proxima \n2) Polaris")).toEqual([
      { kind: "text", content: "Order these:" },
      { kind: "break" },
      { kind: "text", content: "1) Proxima" },
      { kind: "break" },
      { kind: "text", content: "2) Polaris" },
    ]);
  });

  it("handles CRLF newlines", () => {
    expect(splitRichParts("a\r\nb")).toEqual([
      { kind: "text", content: "a" },
      { kind: "break" },
      { kind: "text", content: "b" },
    ]);
  });

  it("keeps a blank line from two newlines", () => {
    expect(splitRichParts("image:\n\n1) What")).toEqual([
      { kind: "text", content: "image:" },
      { kind: "break" },
      { kind: "break" },
      { kind: "text", content: "1) What" },
    ]);
  });

  it("drops leading and trailing breaks", () => {
    expect(splitRichParts("\n text \n")).toEqual([{ kind: "text", content: "text" }]);
  });

  it("puts breaks next to math", () => {
    expect(splitRichParts("$x$\n$y$")).toEqual([
      { kind: "math", latex: "x" },
      { kind: "break" },
      { kind: "math", latex: "y" },
    ]);
  });
});

describe("splitRichParts LaTeX \\\\ line breaks", () => {
  it("treats \\\\ outside math as a break", () => {
    expect(splitRichParts("zeroes? \\\\ W) All \\\\ X) Odd")).toEqual([
      { kind: "text", content: "zeroes?" },
      { kind: "break" },
      { kind: "text", content: "W) All" },
      { kind: "break" },
      { kind: "text", content: "X) Odd" },
    ]);
  });

  it("leaves \\\\ inside math for KaTeX", () => {
    expect(splitRichParts("$a \\\\ b$")).toEqual([{ kind: "math", latex: "a \\\\ b" }]);
  });

  it("does not confuse \\\\( with a \\( math delimiter", () => {
    expect(splitRichParts("a\\\\(b)")).toEqual([
      { kind: "text", content: "a" },
      { kind: "break" },
      { kind: "text", content: "(b)" },
    ]);
  });
});

describe("splitRichParts break runs", () => {
  it("caps a run of breaks at one blank line", () => {
    expect(splitRichParts("image:\n\\\\ \\\\ 1) Which")).toEqual([
      { kind: "text", content: "image:" },
      { kind: "break" },
      { kind: "break" },
      { kind: "text", content: "1) Which" },
    ]);
    expect(splitRichParts("a\n\n\n\nb")).toEqual([
      { kind: "text", content: "a" },
      { kind: "break" },
      { kind: "break" },
      { kind: "text", content: "b" },
    ]);
  });

  it("lays out a mixed-syntax multi-part bonus as intended", () => {
    const text =
      "about the image:\n\\\\ \\\\ 1) Which is true? \\\\ W) A \\\\ X) B\n\\\\\\\\ 2) Identify all";
    expect(splitRichParts(text)).toEqual([
      { kind: "text", content: "about the image:" },
      { kind: "break" },
      { kind: "break" },
      { kind: "text", content: "1) Which is true?" },
      { kind: "break" },
      { kind: "text", content: "W) A" },
      { kind: "break" },
      { kind: "text", content: "X) B" },
      { kind: "break" },
      { kind: "break" },
      { kind: "text", content: "2) Identify all" },
    ]);
  });
});
