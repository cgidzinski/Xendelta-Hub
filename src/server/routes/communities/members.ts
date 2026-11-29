import type { Application, Request, Response } from "express";
import { authenticateToken } from "../../middleware/auth";
import {
  canModerateMember,
  hasPermission,
  isCommunityAdministrator,
  isCommunityOwner,
  memberOf,
} from "../../communities/policy";
import { announceCommunity, loadCommunity, presentCommunity } from "../../communities/service";
import { AppError, callerId } from "../../utils/http";
import { leaveCommunityCalls } from "../../calls/service";
import {
  validate,
  validateParams,
  communityMemberParamSchema,
  communityOwnerSchema,
  communityParamSchema,
  communityTimeoutSchema,
} from "../../utils/validation";

const ok = (res: Response, data: unknown) => res.json({ status: true, message: "", data });

export function registerCommunityMemberRoutes(app: Application) {
  // Leave. The owner can't: hand the community to someone else first, or delete it.
  app.delete(
    "/api/communities/:communityId/membership",
    authenticateToken,
    validateParams(communityParamSchema),
    async (req: Request, res: Response) => {
      const me = callerId(req);
      const community = await loadCommunity(req.params.communityId as string, me);
      if (isCommunityOwner(community, me)) {
        throw new AppError(400, "The owner can't leave: hand the community to someone else first, or delete it");
      }
      community.set(
        "members",
        community.members.filter((m) => m.user_id !== me),
      );
      await community.save();
      announceCommunity(community, [me]);
      ok(res, {});
    },
  );

  // Remove someone. Needs kick members, and only works on people ranked below you; the owner can't be removed.
  app.delete(
    "/api/communities/:communityId/members/:userId",
    authenticateToken,
    validateParams(communityMemberParamSchema),
    async (req: Request, res: Response) => {
      const me = callerId(req);
      const target = req.params.userId as string;
      const community = await loadCommunity(req.params.communityId as string, me);
      if (!hasPermission(community, me, "kickMembers")) throw new AppError(403, "You can't remove people");
      if (target === me) throw new AppError(400, "Use leave to go yourself");
      const member = memberOf(community, target);
      if (!member) throw new AppError(404, "They're not in this community");
      if (member.role === "owner") throw new AppError(400, "The owner can't be removed");
      if (!canModerateMember(community, me, target)) {
        throw new AppError(403, "You can't remove someone at or above your rank");
      }
      await leaveCommunityCalls(String(community._id), target, `You were removed from ${community.name}`);
      community.set(
        "members",
        community.members.filter((m) => m.user_id !== target),
      );
      await community.save();
      announceCommunity(community, [target]);
      ok(res, { community: await presentCommunity(community, me) });
    },
  );

  // Time someone out: until it ends they can read but not post, react or talk in voice. Needs the timeout permission, and
  // only works on people ranked below you who aren't administrators. Timing out again replaces the end.
  app.put(
    "/api/communities/:communityId/members/:userId/timeout",
    authenticateToken,
    validateParams(communityMemberParamSchema),
    validate(communityTimeoutSchema),
    async (req: Request, res: Response) => {
      const me = callerId(req);
      const target = req.params.userId as string;
      const community = await loadCommunity(req.params.communityId as string, me);
      if (!hasPermission(community, me, "timeoutMembers")) throw new AppError(403, "You can't time people out");
      const member = memberOf(community, target);
      if (!member) throw new AppError(404, "They're not in this community");
      if (target === me) throw new AppError(400, "You can't time yourself out");
      if (isCommunityAdministrator(community, target)) {
        throw new AppError(400, "The owner and administrators can't be timed out");
      }
      if (!canModerateMember(community, me, target)) {
        throw new AppError(403, "You can't time out someone at or above your rank");
      }
      const { seconds } = communityTimeoutSchema.parse(req.body);
      member.timeoutUntil = new Date(Date.now() + seconds * 1000);
      await community.save();
      await leaveCommunityCalls(String(community._id), target, `You were timed out in ${community.name}`);
      announceCommunity(community);
      ok(res, { community: await presentCommunity(community, me) });
    },
  );

  // End someone's timeout early.
  app.delete(
    "/api/communities/:communityId/members/:userId/timeout",
    authenticateToken,
    validateParams(communityMemberParamSchema),
    async (req: Request, res: Response) => {
      const me = callerId(req);
      const target = req.params.userId as string;
      const community = await loadCommunity(req.params.communityId as string, me);
      if (!hasPermission(community, me, "timeoutMembers")) throw new AppError(403, "You can't time people out");
      const member = memberOf(community, target);
      if (!member) throw new AppError(404, "They're not in this community");
      if (target !== me && !canModerateMember(community, me, target)) {
        throw new AppError(403, "You can't change the timeout of someone at or above your rank");
      }
      member.timeoutUntil = null;
      await community.save();
      announceCommunity(community);
      ok(res, { community: await presentCommunity(community, me) });
    },
  );

  // Hand the community to another member. Only the owner; they become an ordinary member.
  app.patch(
    "/api/communities/:communityId/owner",
    authenticateToken,
    validateParams(communityParamSchema),
    validate(communityOwnerSchema),
    async (req: Request, res: Response) => {
      const me = callerId(req);
      const community = await loadCommunity(req.params.communityId as string, me);
      if (!isCommunityOwner(community, me)) throw new AppError(403, "Only the owner can hand the community over");
      const to = communityOwnerSchema.parse(req.body).userId;
      if (to === me) throw new AppError(400, "You already own this community");
      if (!memberOf(community, to)) throw new AppError(404, "They're not in this community");
      community.set(
        "members",
        community.members.map((m) => ({
          user_id: m.user_id,
          role: m.user_id === to ? "owner" : "member",
          roleIds: m.roleIds,
          joinedAt: m.joinedAt,
          nickname: m.nickname,
          timeoutUntil: m.timeoutUntil,
        })),
      );
      await community.save();
      announceCommunity(community);
      ok(res, { community: await presentCommunity(community, me) });
    },
  );
}
