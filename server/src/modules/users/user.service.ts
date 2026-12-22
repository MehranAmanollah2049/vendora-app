import type { UpdateMeBody } from "../auth/auth.schemas.js";
import type { UserDocument } from "./user.model.js";

/** What people change on their own profile; absent fields stay. */
export async function updateUser(
  user: UserDocument,
  input: UpdateMeBody,
): Promise<UserDocument> {
  if (input.name !== undefined) user.name = input.name;
  if (input.locale !== undefined) user.locale = input.locale;
  // shortcut: a replaced photo stays in storage (it may be someone else's
  // URL, so it is never deleted from here); sweep orphans with Vercel Blob.
  if (input.avatarUrl !== undefined) user.avatarUrl = input.avatarUrl;
  return user.save();
}
