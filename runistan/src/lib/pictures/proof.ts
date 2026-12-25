import "server-only";
import { createHash, createHmac } from "node:crypto";
import type { Day } from "@/lib/time";

export interface RunNumbers {
  day: Day;
  km: number;
  seconds: number;
}

/**
 * Signs what the reader saw, for the database: this person, this challenge, these numbers, this picture.
 * A run with another number or another picture does not fit the signature, and then a person checks it.
 * `private.is_signed_reading()` in the database works out the same text.
 */
export function signReading(secret: string, userId: string, challengeId: string, { day, km, seconds }: RunNumbers, picture: Buffer): string {
  const hash = createHash("sha256").update(picture).digest("hex");
  return createHmac("sha256", secret).update([userId, challengeId, day, km.toFixed(2), seconds, hash].join("|")).digest("hex");
}
