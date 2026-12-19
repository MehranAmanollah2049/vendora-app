import type { Locale } from "../../lib/locale.js";
import type { UserDocument } from "./user.model.js";

/** What people change on their own profile. */
export async function updateUser(
  user: UserDocument,
  { locale }: { locale: Locale },
): Promise<UserDocument> {
  user.locale = locale;
  return user.save();
}
