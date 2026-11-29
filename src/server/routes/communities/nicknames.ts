import type { Application, Request, Response } from "express";
import { authenticateToken } from "../../middleware/auth";
import { Community } from "../../models/community";
import { canSetNickname, memberOf } from "../../communities/policy";
import { announceCommunity, loadCommunity, presentCommunity } from "../../communities/service";
import { AppError, callerId } from "../../utils/http";
import { validate, validateParams, communityMemberParamSchema, communityNicknameSchema } from "../../utils/validation";

export function registerNicknameRoutes(app: Application) {
  // The name someone goes by in this community: your own, or someone below you with manage nicknames. Empty clears it.
  app.put(
    "/api/communities/:communityId/members/:userId/nickname",
    authenticateToken,
    validateParams(communityMemberParamSchema),
    validate(communityNicknameSchema),
    async (req: Request, res: Response) => {
      const me = callerId(req);
      const target = req.params.userId as string;
      const community = await loadCommunity(req.params.communityId as string, me);
      if (!memberOf(community, target)) throw new AppError(404, "They're not in this community");
      if (!canSetNickname(community, me, target)) throw new AppError(403, "You can't change their nickname");
      const { nickname } = communityNicknameSchema.parse(req.body);

      // One member's field, set in place, so a change to someone else at the same moment isn't overwritten.
      await Community.updateOne(
        { _id: community._id, "members.user_id": target },
        nickname ? { $set: { "members.$.nickname": nickname } } : { $unset: { "members.$.nickname": "" } },
      ).exec();
      const fresh = (await Community.findById(community._id).exec())!;
      announceCommunity(fresh);
      res.json({ status: true, message: "", data: { community: await presentCommunity(fresh, me) } });
    },
  );
}
