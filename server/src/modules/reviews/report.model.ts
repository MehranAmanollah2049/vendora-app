import { model, Schema, type Types } from "mongoose";

/** PRD §3: a seller flags a post on a product their store sells (§4.15.1);
 * admins see the open ones on the post in their queue. */
export type ReportFields = {
  _id: Types.ObjectId;
  targetType: "review" | "question" | "answer";
  targetId: Types.ObjectId;
  storeId: Types.ObjectId;
  userId: Types.ObjectId;
  reason: string;
  note?: string;
  status: "open" | "closed";
  createdAt: Date;
  updatedAt: Date;
};

const reportSchema = new Schema<ReportFields>(
  {
    targetType: {
      type: String,
      enum: ["review", "question", "answer"],
      required: true,
    },
    targetId: { type: Schema.Types.ObjectId, required: true },
    storeId: { type: Schema.Types.ObjectId, required: true },
    userId: { type: Schema.Types.ObjectId, required: true },
    reason: { type: String, required: true },
    note: String,
    status: { type: String, enum: ["open", "closed"], default: "open" },
  },
  { timestamps: true },
);

// A store has one open report per post: reporting it again updates it.
reportSchema.index(
  { targetType: 1, targetId: 1, storeId: 1 },
  { unique: true, partialFilterExpression: { status: "open" } },
);

export const Report = model<ReportFields>("Report", reportSchema);
