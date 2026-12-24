import { model, Schema, type Types } from "mongoose";

/** One admin action or auto-process step (PRD §3.23), kept 180 days. */
export type AuditLogFields = {
  _id: Types.ObjectId;
  actorId: Types.ObjectId | "auto";
  /** `products.approve`, `settings.update`… (PRD §7.3 Audit). */
  action: string;
  entity: string;
  entityId: string | null;
  /** What was sent: the body of the request. */
  changes: Record<string, unknown>;
  at: Date;
};

const auditLogSchema = new Schema<AuditLogFields>(
  {
    actorId: { type: Schema.Types.Mixed, required: true },
    action: { type: String, required: true },
    entity: { type: String, required: true },
    entityId: { type: String, default: null },
    changes: { type: Schema.Types.Mixed, default: () => ({}) },
    at: { type: Date, required: true },
  },
  { minimize: false },
);
auditLogSchema.index({ at: 1 }, { expireAfterSeconds: 180 * 24 * 3600 });
auditLogSchema.index({ actorId: 1, at: -1 });

export const AuditLog = model<AuditLogFields>("AuditLog", auditLogSchema);
