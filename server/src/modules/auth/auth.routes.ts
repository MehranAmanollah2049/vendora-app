import { Router, type RequestHandler } from "express";

import { authenticate } from "../../middleware/authenticate.js";
import { rateLimit } from "../../middleware/rate-limit.js";
import { validate } from "../../middleware/validate.js";
import {
  csrfController,
  getCodeController,
  loginController,
  logoutController,
  meController,
  refreshController,
  resendCodeController,
  signupController,
  verifyCodeController,
} from "./auth.controller.js";
import {
  loginBody,
  signupBody,
  verifyCodeBody,
  type LoginBody,
  type SignupBody,
} from "./auth.schemas.js";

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

// Login, sign-up, the code steps and refresh are exempt from the CSRF token (no usable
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
authRoutes.post("/auth/refresh", refreshPerIp, refreshController);
authRoutes.get("/auth/csrf", authenticate, csrfController);
authRoutes.post("/auth/logout", authenticate, logoutController);

authRoutes.get("/me", authenticate, meController);
