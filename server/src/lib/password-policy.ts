// The policy for every password a person sets (PRD §5). Signing in never
// applies it.
import commonPasswords from "./common-passwords.json" with { type: "json" };

// From the 10,000 most common passwords (SecLists, MIT licence): the ones the
// rules below would accept. Lowercase, so "Password1" counts too.
const COMMON = new Set<string>(commonPasswords);

/** Why `password` can't be used by the account `email`, or null if it can. */
export function passwordProblem(
  password: string,
  email: string,
): string | null {
  if (password.length < 8) return "Use at least 8 characters";
  if (password.length > 128) return "Use at most 128 characters";
  // Letters and digits of any script.
  if (!/\p{L}/u.test(password) || !/\p{Nd}/u.test(password)) {
    return "Use a mix of letters and numbers";
  }
  const lower = password.toLowerCase();
  if (lower === email) return "Don't use your email as your password";
  if (COMMON.has(lower)) return "This password is too common. Choose another";
  return null;
}
