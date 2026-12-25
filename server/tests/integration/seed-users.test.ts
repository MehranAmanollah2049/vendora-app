// The demo seed inserts plain documents: every seeded user must load and
// validate through the model (PRD §18.3), and be able to sign in.
import mongoose from "mongoose";
import { expect, it } from "vitest";

import { buildDemoData } from "../../seed/demo.js";
import { DEMO_TOTP_SECRET, TWO_FACTOR_EMAIL } from "../../seed/reset.js";
import { createApp } from "../../src/app.js";
import { authSettings } from "../../src/config/auth.js";
import { hashPassword } from "../../src/lib/password.js";
import { sealSecret } from "../../src/lib/secret-box.js";
import { totpCode, totpStep } from "../../src/lib/totp.js";
import { useAppCode } from "../../src/modules/auth/two-factor.service.js";
import { User } from "../../src/modules/users/user.model.js";
import { signIn } from "../helpers/auth.js";
import { useTestDb } from "../helpers/db.js";

useTestDb();

it("seeded users validate through the model and sign in", async () => {
  const { users } = buildDemoData({
    now: new Date(),
    adminEmail: "admin@admin.com",
    adminPasswordHash: "unused",
    demoPasswordHash: await hashPassword("Password123!"),
  });
  await mongoose.connection.db!.collection("users").insertMany(users);

  const loaded = await User.find();
  expect(loaded).toHaveLength(users.length);
  for (const user of loaded) await user.validate();

  const jar = await signIn(createApp(), "user@example.com", "Password123!");
  expect(jar.access_token).toBeTruthy();
});

it("seeds the 2FA buyer with the README's authenticator key", async () => {
  const { users } = buildDemoData({
    now: new Date(),
    adminEmail: "admin@admin.com",
    adminPasswordHash: "unused",
    demoPasswordHash: await hashPassword("Password123!"),
    twoFactorSecret: sealSecret(DEMO_TOTP_SECRET, authSettings().totpKey),
  });
  await mongoose.connection.db!.collection("users").insertMany(users);

  const user = (await User.findOne({ email: TWO_FACTOR_EMAIL }))!;
  const code = totpCode(DEMO_TOTP_SECRET, totpStep(new Date()));
  expect(await useAppCode(user, code)).toBe(true);
  expect((await User.find()).filter((u) => u.twoFactor)).toHaveLength(1);
});
