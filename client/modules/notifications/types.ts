// Written from PRD §7.3. Unknown response fields are ignored.
export type NotificationCategory =
  | "orders"
  | "payments"
  | "requests"
  | "qa"
  | "reviews"
  | "seller"
  | "admin"
  | "promotions"
  | "security";

export type Notification = {
  id: string;
  category: NotificationCategory;
  /** Its text is `notifications.types.<type>` in the messages. */
  type: string;
  params: Record<string, string | number>;
  /** A path in this app, without the locale. */
  link: string;
  readAt: string | null;
  createdAt: string;
};

/** In-app toggles: off ⇒ that category isn't created (PRD §4.19). */
export type NotificationSettings = Record<NotificationCategory, boolean>;
