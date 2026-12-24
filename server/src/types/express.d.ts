import type { SessionDocument } from "../modules/auth/session.model.js";
import type { UserDocument } from "../modules/users/user.model.js";

declare global {
  namespace Express {
    interface Request {
      /** Set by `authenticate`; read it through `authOf(req)`. */
      auth?: { user: UserDocument; session: SessionDocument };
      /** The body as sent, for the QStash signature (only on `/internal/`). */
      rawBody?: string;
    }
  }
}
