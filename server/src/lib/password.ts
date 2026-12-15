// Password hashing with argon2id and the OWASP-recommended parameters
// (PRD §5): 19 MiB memory, 2 iterations, 1 lane. Ported from inventory-app;
// the seed uses it so seeded accounts verify exactly like real ones. The auth
// task ports verifyPassword / needsRehash next to it.
import argon2 from "argon2";

const OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19 * 1024,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, OPTIONS);
}
