import { eq } from "drizzle-orm";
import type { Database } from "@modparks/core/db/client";
import { projectMembers, userProfiles, users } from "@modparks/core/db/schema";
import { findProjectPostById } from "@modparks/core/queries/post";

const profileColumns = {
  id: users.id, username: userProfiles.username, displayName: userProfiles.displayName, avatarUrl: userProfiles.avatarUrl,
};

/** 作者を owner、共同編集者を collaborator として、作者を先頭に並べる */
export async function getProjectMembers(db: Database, projectId: string) {
  const project = await findProjectPostById(db, projectId);
  if (!project) return [];

  const [owner, members] = await Promise.all([
    db.select(profileColumns).from(users).leftJoin(userProfiles, eq(users.id, userProfiles.userId)).where(eq(users.id, project.authorId)).get(),
    db.select(profileColumns).from(projectMembers)
      .innerJoin(users, eq(projectMembers.userId, users.id))
      .leftJoin(userProfiles, eq(users.id, userProfiles.userId))
      .where(eq(projectMembers.projectId, projectId)).all(),
  ]);
  return [
    ...(owner ? [{ ...owner, role: "owner" as const }] : []),
    ...members.map((m) => ({ ...m, role: "collaborator" as const })),
  ];
}
