// Story files in chunks (owner, 2026-12-30): on a slow or flaky connection a
// file goes up a small piece at a time, each one confirmed by the server, so
// the progress shown is what really arrived and a lost piece is sent again
// alone, never the whole file. The pieces wait in MongoDB until the last one
// is in; then the file is checked, stored and recorded like any story upload.
// shortcut: the pieces sit in MongoDB (at most a day); move them to Blob
// multipart parts if uploads ever crowd the database.
import { model, Schema, type Types } from "mongoose";

import { storage } from "../../lib/drivers/storage.js";
import {
  AppError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../../lib/errors.js";
import { IMAGE_CONTENT_TYPE, toStoryImage } from "../uploads/image.js";
import { recordStoryUpload } from "./story-upload.js";

/** The largest piece one request carries (well under Vercel's 4.5 MB). */
export const MAX_CHUNK_BYTES = 2 * 1024 * 1024;
const DAY_SECONDS = 24 * 60 * 60;
const VIDEO_EXT = { "video/mp4": "mp4", "video/quicktime": "mov" } as const;

export type ChunkedUploadFields = {
  _id: Types.ObjectId;
  storeId: Types.ObjectId;
  contentType: string;
  size: number;
  /** Bytes confirmed so far: the next piece starts here. */
  received: number;
  /** Set once it is stored, so asking to complete again answers the same. */
  url?: string | null;
  createdAt: Date;
};

const chunkedUploadSchema = new Schema<ChunkedUploadFields>(
  {
    storeId: { type: Schema.Types.ObjectId, required: true },
    contentType: { type: String, required: true },
    size: { type: Number, required: true },
    received: { type: Number, default: 0 },
    url: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);
chunkedUploadSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: DAY_SECONDS },
);
export const ChunkedUpload = model<ChunkedUploadFields>(
  "ChunkedUpload",
  chunkedUploadSchema,
);

type UploadChunkFields = {
  uploadId: Types.ObjectId;
  offset: number;
  data: Buffer;
  createdAt: Date;
};

const uploadChunkSchema = new Schema<UploadChunkFields>(
  {
    uploadId: { type: Schema.Types.ObjectId, required: true },
    offset: { type: Number, required: true },
    data: { type: Buffer, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);
uploadChunkSchema.index({ uploadId: 1, offset: 1 }, { unique: true });
uploadChunkSchema.index({ createdAt: 1 }, { expireAfterSeconds: DAY_SECONDS });
export const UploadChunk = model<UploadChunkFields>(
  "UploadChunk",
  uploadChunkSchema,
);

/** `POST /uploads/chunked { contentType, size }`: opens an upload. */
export async function startChunked(
  storeId: Types.ObjectId,
  contentType: string,
  size: number,
): Promise<{ id: string }> {
  const made = await ChunkedUpload.create({ storeId, contentType, size });
  return { id: made._id.toHexString() };
}

const openUpload = async (storeId: Types.ObjectId, id: string) => {
  const upload = await ChunkedUpload.findOne({ _id: id, storeId }).lean();
  if (!upload) throw new NotFoundError("Upload not found");
  return upload;
};

/** `PUT /uploads/chunked/:id?offset=`: one piece. It is kept only when it
 * starts where the upload is; otherwise (a piece sent again after its answer
 * was lost, or one ahead) nothing changes. Either way the answer says where
 * the next piece starts, so the browser always carries on from there. */
export async function putChunk(
  storeId: Types.ObjectId,
  id: string,
  offset: number,
  data: Buffer,
): Promise<{ received: number }> {
  const upload = await openUpload(storeId, id);
  if (!data.length || offset + data.length > upload.size) {
    throw new ValidationError({ offset: "The piece doesn't fit the file" });
  }
  if (offset !== upload.received || upload.url) {
    return { received: upload.received };
  }
  // An upsert: a piece written before its count was saved is replaced.
  await UploadChunk.updateOne(
    { uploadId: upload._id, offset },
    { $set: { data } },
    { upsert: true },
  );
  const moved = await ChunkedUpload.findOneAndUpdate(
    { _id: upload._id, received: offset },
    { $inc: { received: data.length } },
    { new: true },
  ).lean();
  return {
    received: moved?.received ?? (await openUpload(storeId, id)).received,
  };
}

/** An MP4 or QuickTime file: an `ftyp` box first, whatever the name says. */
const isVideo = (data: Buffer) =>
  data.subarray(4, 8).toString("latin1") === "ftyp";

/** `POST /uploads/chunked/:id/complete`: once every byte is in, the file is
 * checked (a photo re-encoded as for `POST /uploads/images`), stored and
 * recorded for the store. Asking again answers the same URL. */
export async function completeChunked(
  storeId: Types.ObjectId,
  id: string,
): Promise<{ url: string }> {
  const upload = await openUpload(storeId, id);
  if (upload.url) return { url: upload.url };
  if (upload.received !== upload.size) {
    throw new ConflictError("CONFLICT", "The file isn't all here yet");
  }
  // Not lean: documents give the pieces as Buffers.
  const chunks = await UploadChunk.find({ uploadId: upload._id }).sort({
    offset: 1,
  });
  const data = Buffer.concat(chunks.map((c) => c.data));
  if (data.length !== upload.size) {
    throw new ConflictError("CONFLICT", "The file isn't all here yet");
  }
  const video = upload.contentType in VIDEO_EXT;
  if (video && !isVideo(data)) {
    throw new AppError(415, "UNSUPPORTED_MEDIA", "Use an MP4 or MOV video");
  }
  const body = video ? data : await toStoryImage(data);
  const key = `${crypto.randomUUID()}.${
    video ? VIDEO_EXT[upload.contentType as keyof typeof VIDEO_EXT] : "webp"
  }`;
  await recordStoryUpload(key, storeId);
  const { url } = await storage().put(
    key,
    body,
    video ? upload.contentType : IMAGE_CONTENT_TYPE,
  );
  const saved = await ChunkedUpload.findOneAndUpdate(
    { _id: upload._id, url: null },
    { url },
    { new: true },
  ).lean();
  await UploadChunk.deleteMany({ uploadId: upload._id });
  // Two completes at once: the first one's file is the answer (the other's
  // goes with its unshared upload, a day later).
  return { url: saved?.url ?? (await openUpload(storeId, id)).url! };
}
