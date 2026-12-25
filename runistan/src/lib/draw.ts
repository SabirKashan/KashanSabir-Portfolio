import { createHash } from "node:crypto";

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/**
 * The lucky draw, worked out again from what everyone can see. The database does the same in
 * run_lucky_draw(): the winners are the tickets with the lowest sha256 of "seed:ticket".
 */
export function drawWinners(seed: string, tickets: string[], count: number): string[] {
  return tickets
    .map((ticket) => ({ ticket, number: sha256(`${seed}:${ticket}`) }))
    .sort((a, b) => (a.number < b.number ? -1 : 1))
    .slice(0, count)
    .map(({ ticket }) => ticket);
}

/** True when the seed is the one that was fixed before the challenge began. */
export const isSameSeed = (seed: string, seedHash: string) => sha256(seed) === seedHash;
