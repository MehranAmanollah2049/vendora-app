// Typed errors thrown by services and rendered by the error handler into the
// `{ error: { code, message, details, requestId } }` envelope (PRD §7.1).

/** Error codes (PRD §7.2): inventory-app's auth codes plus Vendora's own. */
export type ErrorCode =
  // General and auth (inventory-app §7.2)
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "INVALID_CREDENTIALS"
  | "TOKEN_EXPIRED"
  | "SESSION_REVOKED"
  | "FORBIDDEN"
  | "CSRF_FAILED"
  | "NOT_FOUND"
  | "CONFLICT"
  | "EMAIL_TAKEN"
  | "EMAIL_FAILED"
  | "TOKEN_INVALID_OR_EXPIRED"
  | "CODE_INVALID"
  | "TELEGRAM_AUTH_FAILED"
  | "TELEGRAM_NOT_LINKED"
  | "TELEGRAM_ALREADY_LINKED"
  | "PASSKEY_FAILED"
  | "VERIFICATION_REQUIRED"
  | "OWN_ACCOUNT"
  | "NO_PASSWORD"
  | "RATE_LIMITED"
  | "UNSUPPORTED_MEDIA"
  | "PAYLOAD_TOO_LARGE"
  | "INTERNAL_ERROR"
  // Vendora
  | "CART_CHANGED"
  | "TOO_MANY_UNPAID"
  | "STORE_BUSY"
  | "FEATURED_FULL"
  | "OUT_OF_STOCK"
  | "INSUFFICIENT_FUNDS"
  | "ORDER_NOT_PAYABLE"
  | "ORDER_EXPIRED"
  | "SHIPMENT_NOT_CANCELLABLE"
  | "INVALID_TRANSITION"
  | "PAYMENT_STARTED"
  | "TRACKING_REQUIRED"
  | "ALREADY_ANNOUNCED"
  | "CODE_NOT_FOUND"
  | "CODE_EXPIRED"
  | "CODE_NOT_STARTED"
  | "CODE_USED_UP"
  | "CODE_USER_LIMIT"
  | "CODE_MIN_SUBTOTAL"
  | "CODE_NO_ELIGIBLE_ITEMS"
  | "DUPLICATE_OFFER"
  | "PRODUCT_NOT_APPROVED"
  | "IDENTITY_FIELD_LOCKED"
  | "REQUEST_PENDING"
  | "ALREADY_SELLER"
  | "ALREADY_ADMIN"
  | "LAST_ADMIN"
  | "STORE_SUSPENDED"
  | "TRANSLATION_UNAVAILABLE"
  | "IMAGE_NOT_TRANSPARENT"
  | "POSSIBLE_DUPLICATE"
  | "VOICE_UNAVAILABLE"
  | "MAP_UNAVAILABLE"
  | "PAYMENT_PROVIDER_ERROR"
  | "WEBHOOK_INVALID"
  | "SIGNATURE_INVALID";

export type ErrorDetails = Record<string, unknown>;

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: ErrorDetails,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Not found") {
    super(404, "NOT_FOUND", message);
  }
}

/** 401. `TOKEN_EXPIRED` tells the client to refresh and retry (PRD §5). */
export class UnauthorizedError extends AppError {
  constructor(code: ErrorCode, message = "You need to sign in") {
    super(401, code, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You don't have permission to do this") {
    super(403, "FORBIDDEN", message);
  }
}

export class CsrfError extends AppError {
  constructor() {
    super(403, "CSRF_FAILED", "Request blocked. Reload the page and try again");
  }
}

export class ConflictError extends AppError {
  constructor(code: ErrorCode, message: string, details?: ErrorDetails) {
    super(409, code, message, details);
  }
}

/** 429. The error handler turns `retryAfterSeconds` into `Retry-After`. */
export class RateLimitError extends AppError {
  constructor(readonly retryAfterSeconds: number) {
    super(429, "RATE_LIMITED", "Too many attempts. Try again later");
  }
}

export class ValidationError extends AppError {
  constructor(fields: Record<string, string>, message = "Invalid input") {
    super(422, "VALIDATION_ERROR", message, { fields });
  }
}

/** MongoDB's "unique index violated" error (code 11000). */
export function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}
