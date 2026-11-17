import { describe, expect, test } from "vitest";
import { generateInviteCode, normaliseInviteCode } from "@/rules/invite-code";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Deterministic "random" that yields the given fractions in order, cycling. */
function sequence(values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length];
}

describe("generateInviteCode", () => {
  test("is 8 characters from the unambiguous alphabet", () => {
    const code = generateInviteCode(sequence([0.1, 0.5, 0.9, 0.33, 0.77]));
    expect(code).toHaveLength(8);
    for (const ch of code) expect(ALPHABET).toContain(ch);
  });

  test("maps each random fraction to floor(random * alphabet length)", () => {
    const last = ALPHABET[ALPHABET.length - 1];
    // Fraction 0 → first character; fraction just below 1 → last character.
    const code = generateInviteCode(sequence([0, 0.999999]));
    expect(code).toBe(`${ALPHABET[0]}${last}`.repeat(4));
  });

  test("a fixed fraction yields the same index for every position", () => {
    const index = Math.floor(0.5 * ALPHABET.length);
    expect(generateInviteCode(() => 0.5)).toBe(ALPHABET[index].repeat(8));
  });

  test("the alphabet excludes 0, 1, I and O", () => {
    expect(ALPHABET).toBe("ABCDEFGHJKLMNPQRSTUVWXYZ23456789");
    for (const ch of "01IO") expect(ALPHABET).not.toContain(ch);
  });
});

describe("normaliseInviteCode", () => {
  test("uppercases and strips dashes", () =>
    expect(normaliseInviteCode("abcd-efgh")).toBe("ABCDEFGH"));

  test("strips spaces and accepts mixed case", () =>
    expect(normaliseInviteCode(" ab cd EFgh ")).toBe("ABCDEFGH"));

  test("rejects a code containing 0 (not in the alphabet)", () =>
    expect(normaliseInviteCode("ABCD0FGH")).toBeNull());

  test("rejects I, O and 1", () => {
    expect(normaliseInviteCode("ABCDEFGI")).toBeNull();
    expect(normaliseInviteCode("ABCDEFGO")).toBeNull();
    expect(normaliseInviteCode("ABCDEFG1")).toBeNull();
  });

  test("rejects the wrong length", () => {
    expect(normaliseInviteCode("ABCDEFG")).toBeNull();
    expect(normaliseInviteCode("ABCDEFGHJ")).toBeNull();
    expect(normaliseInviteCode("")).toBeNull();
  });

  test("a generated code normalises to itself", () => {
    const code = generateInviteCode(sequence([0.2, 0.4, 0.6, 0.8]));
    expect(normaliseInviteCode(code.toLowerCase())).toBe(code);
  });
});
