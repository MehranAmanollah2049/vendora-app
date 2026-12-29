// Builds the Express app without listening, so the local server and the
// Vercel function entry share it (PRD §9.2, §16.2).
import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";

import { API_BASE_PATH, API_VERSION } from "./config/api.js";
import { getEnv } from "./config/env.js";
import { connectDb } from "./db/connect.js";
import { logger, logSafeRequest } from "./lib/logger.js";
import { checkOrigin } from "./middleware/check-origin.js";
import { ensureDb } from "./middleware/ensure-db.js";
import { errorHandler, notFound } from "./middleware/error-handler.js";
import { requestId } from "./middleware/request-id.js";
import { addressRoutes } from "./modules/addresses/address.routes.js";
import { adminRoutes } from "./modules/admin/admin.routes.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { cartRoutes } from "./modules/cart/cart.routes.js";
import { brandRoutes } from "./modules/catalog/brand.routes.js";
import { categoryRoutes } from "./modules/catalog/category.routes.js";
import { productRoutes } from "./modules/catalog/product.routes.js";
import { geoRoutes } from "./modules/geo/geo.routes.js";
import { healthRoutes } from "./modules/health/health.routes.js";
import { settingsRoutes } from "./modules/settings/settings.routes.js";
import { homeRoutes } from "./modules/home/home.routes.js";
import { notificationRoutes } from "./modules/notifications/notification.routes.js";
import { orderRoutes } from "./modules/orders/order.routes.js";
import { questionRoutes } from "./modules/questions/question.routes.js";
import { requestRoutes } from "./modules/requests/request.routes.js";
import { realtimeRoutes } from "./modules/realtime/realtime.routes.js";
import { reviewRoutes } from "./modules/reviews/review.routes.js";
import { searchRoutes } from "./modules/search/search.routes.js";
import { storeRoutes } from "./modules/stores/store.routes.js";
import { storyRoutes } from "./modules/stories/story.routes.js";
import { jobRoutes } from "./modules/autoprocess/jobs.routes.js";
import { webhookRoutes } from "./modules/payments/webhook.routes.js";
import { uploadRoutes } from "./modules/uploads/upload.routes.js";
import { listRoutes } from "./modules/lists/list.routes.js";
import { visitRoutes } from "./modules/visits/visit.routes.js";
import { walletRoutes } from "./modules/wallet/wallet.routes.js";
import { summaryRoutes } from "./modules/users/summary.routes.js";
import { sellerRoutes } from "./modules/seller/seller.routes.js";

export function createApp() {
  const env = getEnv();
  const app = express();

  // Exact hop count, never `true` (PRD §6).
  app.set("trust proxy", env.TRUST_PROXY);
  app.disable("x-powered-by");

  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.id,
      // Health checks are polled often; keep them out of the logs.
      autoLogging: { ignore: (req) => req.url?.endsWith("/health") ?? false },
      // No query strings in the logs (PRD §6).
      serializers: { req: logSafeRequest },
    }),
  );
  app.use(
    helmet({
      // A JSON API never serves pages: block everything (PRD §6).
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
      referrerPolicy: { policy: "no-referrer" },
      strictTransportSecurity: env.NODE_ENV === "production",
    }),
  );
  app.use((_req, res, next) => {
    res.setHeader("X-API-Version", String(API_VERSION));
    next();
  });
  app.use(
    express.json({
      limit: "100kb",
      // QStash signs the body as sent (PRD §6).
      verify: (req, _res, buf) => {
        if (req.url?.includes("/internal/jobs/")) {
          (req as express.Request).rawBody = buf.toString("utf8");
        }
      },
    }),
  );
  app.use(cookieParser());

  const api = express.Router();
  // Called by machines, which prove who they are themselves.
  api.use(webhookRoutes);
  api.use(jobRoutes);
  // Every state-changing request must come from the client (PRD §6).
  api.use(checkOrigin);
  // Health reports a down database itself instead of failing here.
  api.use(healthRoutes);
  api.use(settingsRoutes);
  // Files need no database.
  api.use(uploadRoutes);
  api.use(ensureDb);
  api.use(authRoutes);
  api.use(notificationRoutes);
  api.use(realtimeRoutes);
  api.use(addressRoutes);
  api.use(requestRoutes);
  api.use(geoRoutes);
  api.use(brandRoutes);
  api.use(categoryRoutes);
  api.use(productRoutes);
  api.use(homeRoutes);
  api.use(searchRoutes);
  api.use(storeRoutes);
  api.use(storyRoutes);
  api.use(reviewRoutes);
  api.use(questionRoutes);
  api.use(visitRoutes);
  api.use(listRoutes);
  api.use(cartRoutes);
  api.use(orderRoutes);
  api.use(walletRoutes);
  api.use(summaryRoutes);
  api.use(sellerRoutes);
  api.use(adminRoutes);
  app.use(API_BASE_PATH, api);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

// Vercel runs this file through `app.js` (PRD §16.2): connect on cold start;
// a failure is left to the request that needs the database, which retries.
if (process.env.VERCEL) connectDb().catch(() => undefined);

export default createApp();
