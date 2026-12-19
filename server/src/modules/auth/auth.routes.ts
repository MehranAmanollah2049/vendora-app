import { Router, type RequestHandler } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import {
  checkResetLinkController,
  csrfController,
  forgotPasswordController,
  getCodeController,
  loginController,
  logoutController,
  meController,
  refreshController,
  resendCodeController,
  resetPasswordController,
  signupController,
  telegramController,
  updateMeController,
  verifyCodeController,
} from "./auth.controller.js";
import {
  forgotPasswordBody,
  loginBody,
  resetLinkBody,
  resetPasswordBody,
  signupBody,
  telegramBody,
  updateMeBody,
  verifyCodeBody,
  type ForgotPasswordBody,
  type LoginBody,
  type SignupBody,
} from "./auth.schemas.js";
import {
  googleCallbackController,
  googleErrorRedirect,
  googleStartController,
} from "./google.controller.js";

const QUARTER_HOUR = 15 * 60;

/** Slows trying many accounts from one place. */
const loginPerIp = rateLimit({
  name: "login:ip",
  limit: 30,
  windowSeconds: QUARTER_HOUR,
});
/** Slows guessing one account's password. After `validate`, so the email's
 * spellings share one counter. */
const loginPerAccount = rateLimit(
  { name: "login:ip-email", limit: 5, windowSeconds: 60 },
  (req) => `${req.ip ?? ""}|${(req.body as LoginBody).email}`,
);
const signupPerIp = rateLimit({
  name: "signup:ip",
  limit: 10,
  windowSeconds: 60 * 60,
});
/** Keeps strangers from filling someone's inbox with sign-up emails. */
const signupPerEmail = rateLimit(
  { name: "signup:email", limit: 3, windowSeconds: 60 * 60 },
  (req) => (req.body as SignupBody).email,
);
/** On top of the 5 tries each code allows. */
const codeVerifyPerIp = rateLimit({
  name: "code-verify:ip",
  limit: 10,
  windowSeconds: QUARTER_HOUR,
});
/** Both Google routes share one counter: each callback costs a call to
 * Google's token endpoint. */
const googlePerIp = rateLimit({
  name: "google:ip",
  limit: 20,
  windowSeconds: QUARTER_HOUR,
});
const forgotPerIp = rateLimit({
  name: "forgot:ip",
  limit: 10,
  windowSeconds: 60 * 60,
});
/** Keeps strangers from filling someone's inbox with reset links. Answers the
 * same whether or not the email has an account. */
const forgotPerEmail = rateLimit(
  { name: "forgot:email", limit: 3, windowSeconds: 60 * 60 },
  (req) => (req.body as ForgotPasswordBody).email,
);
/** Opening a reset link and saving the password share one counter, so the
 * limit is twice inventory-app's 10. */
const resetPerIp = rateLimit({
  name: "reset:ip",
  limit: 20,
  windowSeconds: QUARTER_HOUR,
});
const refreshPerIp = rateLimit({
  name: "refresh:ip",
  limit: 30,
  windowSeconds: 60,
});

/** Nothing about a session may be cached, errors included. */
const noStore: RequestHandler = (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
};

export const authRoutes = Router();

authRoutes.use(["/auth", "/me"], noStore);

// Login, sign-up, Telegram, the code steps, password reset and refresh are exempt from the CSRF token (no usable
// session in the browser yet); `checkOrigin` still covers them. `authenticate`
// checks the token on the rest.
authRoutes.post(
  "/auth/login",
  validate({ body: loginBody }),
  loginPerIp,
  loginPerAccount,
  loginController,
);
authRoutes.post(
  "/auth/signup",
  validate({ body: signupBody }),
  signupPerIp,
  signupPerEmail,
  signupController,
);
authRoutes.get("/auth/code", getCodeController);
authRoutes.post(
  "/auth/code/verify",
  codeVerifyPerIp,
  validate({ body: verifyCodeBody }),
  verifyCodeController,
);
// Limited by the challenge itself and the per-email code limit.
authRoutes.post("/auth/code/resend", resendCodeController);
// Google sign-in: page navigations, so GETs that answer with redirects. Not
// CSRF-checked: the callback is protected by `state`, and the start only sets
// a cookie and leaves for Google.
authRoutes.get("/auth/google", googlePerIp, googleStartController);
authRoutes.get("/auth/google/callback", googlePerIp, googleCallbackController);
authRoutes.use("/auth/google", googleErrorRedirect);
// Telegram sign-in: anonymous like login, and counted with it.
authRoutes.post(
  "/auth/telegram",
  loginPerIp,
  validate({ body: telegramBody }),
  telegramController,
);
// Password reset: anonymous, so no CSRF token. The token travels in the body,
// which is never logged, not in a URL.
authRoutes.post(
  "/auth/forgot-password",
  validate({ body: forgotPasswordBody }),
  forgotPerIp,
  forgotPerEmail,
  forgotPasswordController,
);
authRoutes.post(
  "/auth/reset-password/check",
  resetPerIp,
  validate({ body: resetLinkBody }),
  checkResetLinkController,
);
authRoutes.post(
  "/auth/reset-password",
  resetPerIp,
  validate({ body: resetPasswordBody }),
  resetPasswordController,
);
authRoutes.post("/auth/refresh", refreshPerIp, refreshController);
authRoutes.get("/auth/csrf", authenticate, csrfController);
authRoutes.post("/auth/logout", authenticate, logoutController);

authRoutes.get("/me", authenticate, meController);
authRoutes.patch(
  "/me",
  authenticate,
  validate({ body: updateMeBody }),
  updateMeController,
);
