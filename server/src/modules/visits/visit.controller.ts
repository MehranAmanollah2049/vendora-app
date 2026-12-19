import type { RequestHandler } from "express";

import { requestLocale } from "../../lib/locale.js";
import { authOf } from "../../middleware/authenticate.js";
import type { RecordVisitBody } from "./visit.schemas.js";
import { listVisits, recordVisit } from "./visit.service.js";

export const listVisitsController: RequestHandler = async (req, res) => {
  res.json({
    data: await listVisits(authOf(req).user._id, requestLocale(req)),
  });
};

export const recordVisitController: RequestHandler = async (req, res) => {
  const { productId } = req.body as RecordVisitBody;
  await recordVisit(authOf(req).user._id, productId);
  res.status(204).end();
};
