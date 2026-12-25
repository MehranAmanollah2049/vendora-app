import type { Types } from "mongoose";

import type { NotificationCategory } from "../users/user.types.js";

/** `password` includes the emailed or app code. */
export type SignInMethod = "password" | "google" | "telegram" | "passkey";

/** What can be told, and the values its text needs (PRD §3.19). The text
 * itself is the client's: `notifications.types.<type>` in every locale. A
 * feature adds its types here together with their messages.
 * shortcut: `product` is the English title in every locale; store the L10n
 * title and resolve it on read once people ask for translated titles. */
export type NotificationContent =
  | {
      category: "reviews";
      type: "review.approved" | "review.shown";
      params: { product: string };
    }
  | {
      /** `reason`: the admin's, as they wrote it (PRD §4.15.1). */
      category: "reviews";
      type: "review.rejected" | "review.hidden";
      params: { product: string; reason: string };
    }
  | {
      category: "qa";
      type:
        | "question.rejected"
        | "question.hidden"
        | "answer.rejected"
        | "answer.hidden";
      params: { product: string; reason: string };
    }
  | {
      /** To the others who answered the same question (PRD §4.19). */
      category: "qa";
      type: "answer.added";
      params: { product: string };
    }
  | {
      /** To every admin: a seller reported a post (PRD §4.15.1). */
      category: "admin";
      type: "report.created";
      params: { store: string; product: string };
    }
  | {
      category: "qa";
      type: "answer.created";
      params: { author: string; product: string };
    }
  | {
      category: "qa";
      type: "question.approved" | "answer.approved";
      params: { product: string };
    }
  | {
      /** To the sellers of the product it is about. */
      category: "seller";
      type: "question.created";
      params: { product: string };
    }
  | {
      category: "security";
      type: "session.created";
      /** `device` is the new Session's label, "Chrome on Windows". */
      params: { method: SignInMethod; device: string };
    }
  | {
      category: "orders";
      type: "order.paid" | "order.expired";
      params: { number: string };
    }
  | {
      /** Money that came after its order ended, put in the wallet. */
      category: "payments";
      type: "order.refunded";
      params: { number: string };
    }
  | {
      /** To the buyer, as one shipment of the order moves on (9F). */
      category: "orders";
      type:
        | "shipment.checking"
        | "shipment.sending"
        | "shipment.delivered"
        | "shipment.cancelled";
      params: { number: string };
    }
  | {
      /** To the seller who sent the product, once an admin decides (10C). */
      category: "seller";
      type: "product.approved" | "product.rejected";
      params: { product: string };
    }
  | {
      /** To the seller who suggested an edit, once an admin decides (10D). */
      category: "seller";
      type: "suggestion.approved" | "suggestion.rejected";
      params: { product: string };
    }
  | {
      /** To the owner of the store that sends it. */
      category: "seller";
      type:
        "shipment.created" | "shipment.released" | "shipment.buyer_cancelled";
      params: { number: string };
    }
  | {
      /** To the store's owner, as an admin suspends or reopens it (10K). */
      category: "seller";
      type: "store.suspended";
      params: { reason: string };
    }
  | {
      category: "seller";
      type: "store.activated";
      params: Record<string, never>;
    }
  | {
      /** A top-up was paid and is in the wallet. `amount` in dollars. */
      category: "payments";
      type: "wallet.topped_up";
      params: { amount: number };
    }
  | {
      /** To the store's owner, once an admin or auto-process decides. */
      category: "seller";
      type: "withdrawal.approved" | "withdrawal.rejected";
      params: Record<string, never>;
    }
  | {
      /** A store's code, to its past buyers (PRD §4.14.1). `value`: percent,
       * or dollars for a fixed code; `min` in dollars; `ends` in ms. */
      category: "promotions";
      type: "code.announced";
      params: {
        store: string;
        code: string;
        type: "percent" | "fixed";
        value: number;
        min: number;
        ends: number;
      };
    }
  | {
      /** A seller, admin or close-store request was decided (10I). */
      category: "requests";
      type: "request.approved";
      params: { kind: "seller" | "admin" | "close_store" };
    }
  | {
      category: "requests";
      type: "request.rejected";
      params: { kind: "seller" | "admin" | "close_store"; reason: string };
    }
  | {
      category: "security";
      type: "password.reset" | "password.changed";
      params: Record<string, never>;
    }
  | {
      /** `email` is the new address. */
      category: "security";
      type: "email.changed";
      params: { email: string };
    }
  | {
      category: "security";
      type: "account.connected" | "account.disconnected";
      params: { provider: "google" | "telegram" };
    }
  | {
      category: "security";
      type: "two_factor.enabled" | "two_factor.disabled";
      params: Record<string, never>;
    }
  | {
      /** `left`: the recovery codes still unused. */
      category: "security";
      type: "two_factor.recovery_used";
      params: { left: number };
    }
  | {
      /** `name`: the passkey's, as shown in Profile. */
      category: "security";
      type: "passkey.added" | "passkey.removed";
      params: { name: string };
    }
  | {
      /** An admin gave or took the admin role (10J). */
      category: "security";
      type: "role.changed";
      params: { role: "user" | "admin" };
    };

export type NotificationFields = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  category: NotificationCategory;
  type: string;
  params: Record<string, string | number>;
  /** A path in the client, without the locale. */
  link: string;
  readAt: Date | null;
  createdAt: Date;
};

/** The `Notification` shape the API returns (PRD §7.3). */
export type PublicNotification = {
  id: string;
  category: NotificationCategory;
  type: string;
  params: Record<string, string | number>;
  link: string;
  readAt: string | null;
  createdAt: string;
};
