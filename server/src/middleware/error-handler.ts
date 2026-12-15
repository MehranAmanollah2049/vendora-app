import type { ErrorRequestHandler, RequestHandler } from "express";

import { AppError, RateLimitError } from "../lib/errors.js";

/** Unknown routes return the standard 404 envelope. */
export const notFound: RequestHandler = () => {
  throw new AppError(404, "NOT_FOUND", "Route not found");
};

type HttpError = Error & { status?: number; type?: string };

/** Errors from Express's body parser, mapped to API error codes. */
function fromBodyParser(error: HttpError): AppError | undefined {
  if (error.type === "entity.too.large") {
    return new AppError(413, "PAYLOAD_TOO_LARGE", "Request body is too large");
  }
  if (error.type === "entity.parse.failed") {
    return new AppError(400, "BAD_REQUEST", "Request body is not valid JSON");
  }
  if (error.status && error.status >= 400 && error.status < 500) {
    return new AppError(error.status, "BAD_REQUEST", "Bad request");
  }
  return undefined;
}

/**
 * Renders every error as `{ error: { code, message, details, requestId } }`
 * (PRD §7.1). Unexpected errors are logged and never leak stack traces or
 * database messages to the client (PRD §6).
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const error = err as HttpError;
  const known = error instanceof AppError ? error : fromBodyParser(error);
  if (!known) req.log.error({ err: error }, "unhandled error");

  const appError =
    known ?? new AppError(500, "INTERNAL_ERROR", "Something went wrong");
  if (appError instanceof RateLimitError) {
    res.set("Retry-After", String(appError.retryAfterSeconds));
  }
  res.status(appError.status).json({
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details ? { details: appError.details } : {}),
      requestId: String(res.getHeader("X-Request-Id") ?? ""),
    },
  });
};
