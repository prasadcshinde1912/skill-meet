import "server-only";

import { randomInt } from "node:crypto";
import {
  INVITE_CODE_ALPHABET,
  INVITE_CODE_LENGTH,
} from "@/lib/validation/meeting";

/**
 * Generate a short invite code using a cryptographically secure RNG.
 *
 * The 32-character alphabet excludes O, 0, I and 1 so codes are easy to read
 * aloud. Uniqueness is enforced by the database; callers retry on collisions.
 */
export function generateInviteCode(): string {
  let code = "";
  for (let index = 0; index < INVITE_CODE_LENGTH; index += 1) {
    code += INVITE_CODE_ALPHABET[randomInt(INVITE_CODE_ALPHABET.length)];
  }
  return code;
}
