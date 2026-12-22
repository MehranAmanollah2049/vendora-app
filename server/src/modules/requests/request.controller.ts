import type { RequestHandler } from "express";

import { authOf } from "../../middleware/authenticate.js";
import type { RequestBody, RequestParams } from "./request.schemas.js";
import { cancelRequest, myRequests, sendRequest } from "./request.service.js";

export const myRequestsController: RequestHandler = async (req, res) => {
  res.json({ data: await myRequests(authOf(req).user._id) });
};

export const sendRequestController: RequestHandler = async (req, res) => {
  const data = await sendRequest(authOf(req).user, req.body as RequestBody);
  res.status(201).json({ data });
};

export const cancelRequestController: RequestHandler = async (req, res) => {
  const { id } = req.params as RequestParams;
  res.json({ data: await cancelRequest(authOf(req).user._id, id) });
};
