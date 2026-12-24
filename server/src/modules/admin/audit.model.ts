import { model, Schema, type Types } from "mongoose";

/** One changed field: the value before and after (absent when too big to
 * show, or for a value that was only sent). */
export type AuditChange = { field: string; from?: unknown; to?: unknown };

/** One admin action or auto-process step (PRD §3.23), kept 180 days. */
export type AuditLogFields = {
  _id: Types.ObjectId;
  actorId: Types.ObjectId | "auto";
  /** `products.approve`, `settings.update`… (PRD §7.3 Audit). */
  action: string;
  entity: string;
  entityId: string | null;
  /** The changed record's name (a string or localized text), if it has one. */
  target: unknown;
  /** The fields that changed; for actions with no single record, what was
   * sent. */
  changes: AuditChange[];
  at: Date;
};

const auditLogSchema = new Schema<AuditLogFields>(
  {
    actorId: { type: Schema.Types.Mixed, required: true },
    action: { type: String, required: true },
    entity: { type: String, required: true },
    entityId: { type: String, default: null },
    target: { type: Schema.Types.Mixed, default: null },
    changes: { type: Schema.Types.Mixed, default: () => [] },
    at: { type: Date, required: true },
  },
  { minimize: false },
);
auditLogSchema.index({ at: 1 }, { expireAfterSeconds: 180 * 24 * 3600 });
auditLogSchema.index({ actorId: 1, at: -1 });

export const AuditLog = model<AuditLogFields>("AuditLog", auditLogSchema);
