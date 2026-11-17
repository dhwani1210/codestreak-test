/** Unambiguous alphabet: no 0/O, 1/I. */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

/** Generates an 8-character invite code. `random` must return values in [0, 1). */
export function generateInviteCode(random: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += ALPHABET[Math.floor(random() * ALPHABET.length)];
  }
  return code;
}

/**
 * Normalises user input into a canonical code: uppercase, spaces and dashes removed.
 * Returns null when the result is not exactly 8 characters from the alphabet.
 */
export function normaliseInviteCode(input: string): string | null {
  const cleaned = input.toUpperCase().replace(/[\s-]/g, "");
  if (cleaned.length !== CODE_LENGTH) {
    return null;
  }
  for (const ch of cleaned) {
    if (!ALPHABET.includes(ch)) {
      return null;
    }
  }
  return cleaned;
}
