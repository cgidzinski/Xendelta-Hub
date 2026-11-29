import type { Community, CommunityPermission, CommunityRoleInfo } from "@shared/communities";

// What the server decides, mirrored here so the screen can hide or disable what would be refused. The server still
// checks every request (communities/policy.ts), so this is only about not offering what won't work.

/** How high a person ranks: the owner above everything, others by their highest role (0 with none). */
export function rankOf(community: Pick<Community, "members" | "roles">, userId: string): number {
  const member = community.members.find((m) => m.user_id === userId);
  if (!member) return -1;
  if (member.role === "owner") return Infinity;
  const held = new Set(member.roleIds);
  return Math.max(0, ...community.roles.filter((r) => held.has(r._id)).map((r) => r.position));
}

/** May the viewer change this role (or give it to people and take it away)? */
export function canManageRoleClient(
  community: Pick<Community, "members" | "roles" | "permissions" | "ownerId">,
  viewerId: string,
  role: Pick<CommunityRoleInfo, "everyone" | "position" | "permissions">,
): boolean {
  if (community.ownerId === viewerId) return true;
  // A role that has administrator is only for administrators to change or hand out.
  if (role.permissions.includes("administrator") && !community.permissions.includes("administrator")) return false;
  return community.permissions.includes("manageRoles") && !role.everyone && role.position < rankOf(community, viewerId);
}

/** May the viewer set the nickname this person goes by? Their own always; someone else's with the permission, below them. */
export function canSetNicknameClient(
  community: Pick<Community, "members" | "roles" | "permissions">,
  viewerId: string,
  targetId: string,
): boolean {
  if (viewerId === targetId) return true;
  return community.permissions.includes("manageNicknames") && rankOf(community, targetId) < rankOf(community, viewerId);
}

/** May the viewer remove or ban this person? Never themselves or the owner; others only below the viewer's rank. */
export function canModerateClient(
  community: Pick<Community, "members" | "roles" | "ownerId">,
  viewerId: string,
  targetId: string,
): boolean {
  if (viewerId === targetId || community.ownerId === targetId) return false;
  if (community.ownerId === viewerId) return true;
  return rankOf(community, targetId) < rankOf(community, viewerId);
}

/** Whether someone is the owner or has a role with administrator (they can't be timed out). */
export function isAdministratorClient(community: Pick<Community, "members" | "roles">, userId: string): boolean {
  const member = community.members.find((m) => m.user_id === userId);
  if (!member) return false;
  if (member.role === "owner") return true;
  const held = new Set(member.roleIds);
  return community.roles.some((r) => (r.everyone || held.has(r._id)) && r.permissions.includes("administrator"));
}

/** May the viewer give this permission to a role? Only ones they hold themselves. */
export const canGrantClient = (community: Pick<Community, "permissions">, permission: CommunityPermission) =>
  community.permissions.includes(permission);

/** How many people have a role (everyone has the everyone role). */
export const roleMemberCount = (
  community: Pick<Community, "members">,
  role: Pick<CommunityRoleInfo, "_id" | "everyone">,
) => (role.everyone ? community.members.length : community.members.filter((m) => m.roleIds.includes(role._id)).length);
