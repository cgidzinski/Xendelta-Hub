import type { Application, Request, Response } from "express";
import { authenticateToken } from "../../middleware/auth";
import { CommunityBan } from "../../models/communityBan";
import { CommunityInvite } from "../../models/communityInvite";
import { User } from "../../models/user";
import { loadPeople } from "../../chat/service";
import { canModerateMember, hasPermission, memberOf } from "../../communities/policy";
import { announceCommunity, loadCommunity, presentCommunity } from "../../communities/service";
import { realtime } from "../../realtime";
import { leaveCommunityCalls } from "../../calls/service";
import { AppError, callerId } from "../../utils/http";
import {
  validate,
  validateParams,
  communityBanSchema,
  communityMemberParamSchema,
  communityParamSchema,
} from "../../utils/validation";
import { COMMUNITY_MAX_BANS, type CommunityBanInfo } from "@shared/communities";

const ok = (res: Response, data: unknown) => res.json({ status: true, message: "", data });
const needBan = (community: Parameters<typeof hasPermission>[0], me: string) => {
  if (!hasPermission(community, me, "banMembers")) throw new AppError(403, "You can't ban people from this community");
};

// Bans: a banned person is taken out of the community, their open invite goes, and they can't be invited back or accept
// an invite until the ban is lifted (routes/communities/invites.ts checks). There are no invite links or public joining,
// so invites are the only way in.
export function registerBanRoutes(app: Application) {
  // Everyone banned, newest first. For people who can ban.
  app.get(
    "/api/communities/:communityId/bans",
    authenticateToken,
    validateParams(communityParamSchema),
    async (req: Request, res: Response) => {
      const me = callerId(req);
      const community = await loadCommunity(req.params.communityId as string, me);
      needBan(community, me);
      const bans = await CommunityBan.find({ communityId: String(community._id) })
        .sort({ createdAt: -1 })
        .limit(COMMUNITY_MAX_BANS)
        .lean()
        .exec();
      const people = await loadPeople(bans.map((b) => b.userId));
      const list: CommunityBanInfo[] = bans.flatMap((b) => {
        const person = people.get(b.userId);
        return person
          ? [{ person, reason: b.reason ?? "", bannedBy: b.bannedBy, createdAt: b.createdAt.toISOString() }]
          : [];
      });
      ok(res, { bans: list });
    },
  );

  // Ban someone, with an optional reason. Works on a member ranked below you, or on someone who isn't in the community.
  app.put(
    "/api/communities/:communityId/bans/:userId",
    authenticateToken,
    validateParams(communityMemberParamSchema),
    validate(communityBanSchema),
    async (req: Request, res: Response) => {
      const me = callerId(req);
      const target = req.params.userId as string;
      const community = await loadCommunity(req.params.communityId as string, me);
      needBan(community, me);
      if (target === me) throw new AppError(400, "You can't ban yourself");
      const member = memberOf(community, target);
      if (member?.role === "owner") throw new AppError(400, "The owner can't be banned");
      if (!canModerateMember(community, me, target)) {
        throw new AppError(403, "You can't ban someone at or above your rank");
      }
      if (!member && !(await User.exists({ _id: target }).exec())) throw new AppError(404, "That person doesn't exist");

      const communityId = String(community._id);
      const { reason } = communityBanSchema.parse(req.body);
      const existing = await CommunityBan.findOne({ communityId, userId: target }).exec();
      if (existing) {
        existing.reason = reason;
        await existing.save();
      } else {
        if ((await CommunityBan.countDocuments({ communityId }).exec()) >= COMMUNITY_MAX_BANS) {
          throw new AppError(400, `A community can have at most ${COMMUNITY_MAX_BANS} people banned`);
        }
        await CommunityBan.create({ communityId, userId: target, bannedBy: me, reason });
      }

      const invite = await CommunityInvite.findOneAndDelete({ communityId, userId: target }).exec();
      if (invite) realtime.toUsers([target], "community:invite", { communityId });
      if (member) {
        await leaveCommunityCalls(communityId, target, `You were banned from ${community.name}`);
        community.set(
          "members",
          community.members.filter((m) => m.user_id !== target),
        );
        await community.save();
        announceCommunity(community, [target]);
      }
      ok(res, { community: await presentCommunity(community, me) });
    },
  );

  // Lift a ban. They can be invited again; nothing else comes back.
  app.delete(
    "/api/communities/:communityId/bans/:userId",
    authenticateToken,
    validateParams(communityMemberParamSchema),
    async (req: Request, res: Response) => {
      const me = callerId(req);
      const community = await loadCommunity(req.params.communityId as string, me);
      needBan(community, me);
      const removed = await CommunityBan.findOneAndDelete({
        communityId: String(community._id),
        userId: req.params.userId as string,
      }).exec();
      if (!removed) throw new AppError(404, "They aren't banned");
      ok(res, {});
    },
  );
}
