import { eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { users, userProfiles } from "@modparks/core/db/schema";

/** プロフィール編集フォーム（/profile）。表示名は必須で、users.name も揃える */
export async function updateProfileForm(db: Database, userId: string, formData: FormData) {
  const displayName = formData.get("displayName") as string | null;
  const bio = formData.get("bio") as string | null;
  const avatarUrl = formData.get("avatarUrl") as string | null;
  if (!displayName) return { error: "displayNameRequired" };

  await db.update(userProfiles).set({ displayName, bio: bio || null, avatarUrl: avatarUrl || null }).where(eq(userProfiles.userId, userId)).run();
  await db.update(users).set({ name: displayName }).where(eq(users.id, userId)).run();

  return { success: true };
}
