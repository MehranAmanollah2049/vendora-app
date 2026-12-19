/** "yousef@example.com" → "yo•••@example.com" (PRD §12.9). */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  return at > 2 ? `${email.slice(0, 2)}•••${email.slice(at)}` : email;
}
