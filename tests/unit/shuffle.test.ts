import { describe, expect, it } from "vitest";
import type { PublicQuestion } from "@/content/schema";
import { seededShuffle, shuffleChoices } from "@/server/shuffle";

const items = ["a", "b", "c", "d", "e", "f"];

describe("seededShuffle", () => {
  it("is deterministic for a seed", () => {
    expect(seededShuffle(items, "s1:q1")).toEqual(seededShuffle(items, "s1:q1"));
  });
  it("is a permutation and does not mutate the input", () => {
    const out = seededShuffle(items, "s1:q1");
    expect([...out].sort()).toEqual(items);
    expect(items).toEqual(["a", "b", "c", "d", "e", "f"]);
  });
  it("is not the identity for a known seed, and differs between seeds", () => {
    expect(seededShuffle(items, "s1:q1")).not.toEqual(items);
    const orders = new Set(["x", "y", "z", "w", "v"].map((s) => seededShuffle(items, s).join("")));
    expect(orders.size).toBeGreaterThan(1);
  });
});

describe("shuffleChoices", () => {
  const q = (): PublicQuestion => ({
    id: "q",
    type: "review_ai",
    prompt: "p",
    code: "",
    choices: ["r1", "r2", "r3", "r4"].map((id) => ({ id, text: id })),
  });
  it("keeps every choice id/text pair and is stable per seed", () => {
    const a = shuffleChoices(q(), "seed-1");
    expect([...a.choices!.map((c) => c.id)].sort()).toEqual(["r1", "r2", "r3", "r4"]);
    expect(a.choices!.every((c) => c.id === c.text)).toBe(true);
    expect(shuffleChoices(q(), "seed-1")).toEqual(a);
  });
  it("leaves questions without choices alone", () => {
    const t: PublicQuestion = { id: "t", type: "tap_bug", prompt: "p", code: "x" };
    expect(shuffleChoices(t, "s")).toEqual({ id: "t", type: "tap_bug", prompt: "p", code: "x" });
  });
});
