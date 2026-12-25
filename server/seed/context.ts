/** What the generators need from the outside. The same context always gives
 * the same documents (argon2 salts differ per hash, so hashes come in here). */
export type SeedContext = {
  now: Date;
  adminEmail: string;
  adminPasswordHash: string;
  demoPasswordHash: string;
  /** The main seller's (TechHub owner's) own password; falls back to the demo one. */
  sellerPasswordHash?: string;
  /** `DEMO_TOTP_SECRET`, sealed with TOTP_ENCRYPTION_KEY (a random IV each
   * time, so it comes in here too); without it nobody has 2FA on. */
  twoFactorSecret?: string;
};
