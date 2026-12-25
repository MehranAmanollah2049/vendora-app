import { Router } from "express";
import { z } from "zod";

import { authenticate, authOf } from "../../middleware/authenticate.js";
import { noStore } from "../../middleware/no-store.js";
import { validate } from "../../middleware/validate.js";
import { authorizeChannel } from "./realtime.service.js";

const realtimeAuthBody = z.strictObject({
  // It's part of what gets signed, so only Pusher's own format passes.
  socketId: z.string().regex(/^\d+\.\d+$/, "Must be a socket id"),
  channel: z.string().max(200),
});

export const realtimeRoutes = Router();

realtimeRoutes.post(
  "/realtime/auth",
  noStore,
  authenticate,
  validate({ body: realtimeAuthBody }),
  (req, res) => {
    const { socketId, channel } = req.body as z.infer<typeof realtimeAuthBody>;
    const { user, session } = authOf(req);
    res.json({
      data: authorizeChannel(user, session._id, socketId, channel),
    });
  },
);
