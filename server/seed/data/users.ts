// Users (PRD §3.1): the admin, one seller per seller store and 10 buyers.
import type { Types } from "mongoose";

import type { SeedContext } from "../context.js";
import { DAY, oid, prng, SEED } from "../ids.js";
import { SELLER_STORES } from "./stores.js";

const LOCALES = ["en", "fa", "ar", "ckb"] as const;
const NOTIFICATION_CATEGORIES = [
  "orders",
  "payments",
  "requests",
  "qa",
  "reviews",
  "seller",
  "admin",
  "promotions",
  "security",
] as const;

export type UserDoc = {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  emailVerifiedAt: Date;
  role: "user" | "admin";
  status: "active" | "deactivated";
  storeId?: Types.ObjectId;
  locale: (typeof LOCALES)[number];
  notificationPrefs: Record<(typeof NOTIFICATION_CATEGORIES)[number], boolean>;
  lastLoginAt: Date;
  twoFactor?: {
    secret: string;
    enabledAt: Date;
    lastStep: number;
    recoveryCodes: string[];
  };
  createdAt: Date;
  updatedAt: Date;
};

export const BUYERS = [
  ["Alex Morgan", "user@example.com"],
  ["Maryam Hosseini", "user2@example.com"],
  ["Yousef Al-Amin", "user3@example.com"],
  ["Hana Salih", "user4@example.com"],
  ["Emily Chen", "user5@example.com"],
  ["Reza Karimi", "user6@example.com"],
  ["Noor Khalil", "user7@example.com"],
  ["Karwan Aziz", "user8@example.com"],
  ["Olivia Bennett", "user9@example.com"],
  ["Ali Mohammadi", "user10@example.com"],
] as const;

export function buildUsers(ctx: SeedContext): UserDoc[] {
  const random = prng(SEED + 1);
  const prefs = Object.fromEntries(
    NOTIFICATION_CATEGORIES.map((c) => [c, true]),
  ) as UserDoc["notificationPrefs"];

  const user = (
    name: string,
    email: string,
    extra: Partial<UserDoc> = {},
  ): UserDoc => {
    const createdAt = new Date(
      ctx.now.getTime() - (30 + Math.floor(random() * 300)) * DAY,
    );
    return {
      _id: oid(`user:${email}`),
      name,
      email,
      passwordHash: ctx.demoPasswordHash,
      emailVerifiedAt: createdAt,
      role: "user",
      status: "active",
      locale: LOCALES[Math.floor(random() * LOCALES.length)]!,
      notificationPrefs: { ...prefs },
      lastLoginAt: new Date(
        ctx.now.getTime() - Math.floor(random() * 14) * DAY,
      ),
      createdAt,
      updatedAt: createdAt,
      ...extra,
    };
  };

  return [
    user("Admin", ctx.adminEmail.toLowerCase(), {
      _id: oid("user:admin"),
      role: "admin",
      passwordHash: ctx.adminPasswordHash,
      locale: "en",
    }),
    ...SELLER_STORES.map(({ owner: [name, email], slug }, i) =>
      user(name, email, {
        storeId: oid(`store:${slug}`),
        ...(i === 0 && ctx.sellerPasswordHash
          ? { passwordHash: ctx.sellerPasswordHash }
          : {}),
      }),
    ),
    ...BUYERS.map(([name, email]) =>
      user(
        name,
        email,
        // One buyer with 2FA on (`DEMO_TOTP_SECRET`, seed/reset.ts).
        email === "user2@example.com" && ctx.twoFactorSecret
          ? {
              twoFactor: {
                secret: ctx.twoFactorSecret,
                enabledAt: ctx.now,
                lastStep: 0,
                recoveryCodes: [],
              },
            }
          : {},
      ),
    ),
  ];
}
