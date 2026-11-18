import { describe, expect, it } from "vitest";
import { splitInlineCode } from "@/lib/inline-code";

describe("splitInlineCode", () => {
  it("returns plain text as one segment", () => {
    expect(splitInlineCode("hello")).toEqual([{ text: "hello", code: false }]);
  });
  it("wraps odd segments as code and drops backticks", () => {
    expect(splitInlineCode("`- 1` subtracts one")).toEqual([
      { text: "- 1", code: true },
      { text: " subtracts one", code: false },
    ]);
  });
  it("handles several spans", () => {
    expect(splitInlineCode("a `b` c `d`").map((s) => s.code)).toEqual([false, true, false, true]);
  });
  it("keeps an unmatched backtick literal", () => {
    const out = splitInlineCode("a `b");
    expect(out).toEqual([{ text: "a `b", code: false }]);
  });
  it("never treats html as markup", () => {
    expect(splitInlineCode("<b>x</b>")[0].text).toBe("<b>x</b>");
  });
});
