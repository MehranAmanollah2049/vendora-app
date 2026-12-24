import { trusted } from "mongoose";

import { User } from "../users/user.model.js";
import { AuditLog } from "./audit.model.js";
import type { AuditQuery } from "./admin.schemas.js";
import type { AdminAuditEntry } from "./admin.types.js";

export const AUDIT_PER_PAGE = 20;
const escape = (q: string) => q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The audit log (PRD §12.8), newest first: by who did it (people or
 * auto-process) and by words of the action. `empty`: nothing was ever
 * logged (the page words it differently). */
function searchOf(q: string) {
  const name = new RegExp(escape(q), "i");
  return [
    { action: new RegExp(escape(q).replace(/\s+/g, "."), "i") },
    { target: name },
    ...["en", "fa", "ar", "ckb"].map((l) => ({ [`target.${l}`]: name })),
  ];
}

export async function listAudit({ actor, q, page }: AuditQuery): Promise<{
  data: AdminAuditEntry[];
  total: number;
  empty: boolean;
}> {
  const filter = {
    ...(actor === "auto" && { actorId: "auto" }),
    ...(actor === "people" && { actorId: trusted({ $ne: "auto" }) }),
    // "products approve" finds `products.approve`; a name finds its record.
    ...(q && { $or: searchOf(q) }),
  };
  const [rows, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ at: -1, _id: -1 })
      .skip((page - 1) * AUDIT_PER_PAGE)
      .limit(AUDIT_PER_PAGE)
      .lean(),
    AuditLog.countDocuments(filter),
  ]);
  const [people, any] = await Promise.all([
    User.find({
      _id: trusted({
        $in: rows.flatMap((r) => (r.actorId === "auto" ? [] : [r.actorId])),
      }),
    })
      .select("name avatarUrl")
      .lean(),
    total > 0 || AuditLog.exists({}),
  ]);
  const personOf = new Map(people.map((u) => [String(u._id), u]));
  return {
    data: rows.map((r) => {
      const person =
        r.actorId === "auto" ? null : personOf.get(String(r.actorId));
      return {
        id: r._id.toHexString(),
        at: r.at.toISOString(),
        actor:
          r.actorId === "auto"
            ? "auto"
            : {
                id: String(r.actorId),
                // Someone since deleted (a demo reset) keeps the entry.
                name: person?.name ?? "",
                avatarUrl: person?.avatarUrl ?? null,
              },
        action: r.action,
        entity: r.entity,
        entityId: r.entityId,
        target: r.target ?? null,
        changes: Array.isArray(r.changes) ? r.changes : [],
      };
    }),
    total,
    empty: !any,
  };
}
