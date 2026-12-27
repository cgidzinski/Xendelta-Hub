import express = require("express");
import { User } from "../../models/user";
import { FileRecord } from "../../models/fileRecord";
import { XenDriveFile } from "../../models/xendriveFile";
import { XenDriveUploadSession } from "../../models/xendriveUploadSession";
import { authenticateToken } from "../../middleware/auth";
import { requireAdmin } from "../../middleware/admin";
import {
  adminStorageQuerySchema,
  adminUserFilesQuerySchema,
  adminUserIdParamSchema,
  validateParams,
  validateQuery,
} from "../../utils/validation";
import { AppError } from "../../utils/http";
import { driveSourceApp } from "../../utils/driveSources";
import { usageForAll } from "../../utils/xendriveUtils";
import { storageByApp } from "../../utils/adminStats";
import type { AdminStorageReport, AdminUserFile, Paged } from "@shared/admin";

const admin = [authenticateToken, requireAdmin];
const ABANDONED_AFTER_MS = 60 * 60 * 1000;

export function registerAdminStorageRoutes(app: express.Application) {
  // What people have stored and where it is, plus the largest drives.
  app.get("/api/admin/storage", ...admin, validateQuery(adminStorageQuerySchema), async (_req, res) => {
    const [users, usage, byApp, appRows, abandoned, orphaned] = await Promise.all([
      User.find({}, "username avatar").lean(),
      usageForAll(),
      storageByApp(),
      FileRecord.aggregate<{ _id: unknown; bytes: number }>([
        { $match: { bucket: "private", "space.app": { $ne: "xendrive" } } },
        { $group: { _id: "$uploadedBy", bytes: { $sum: { $ifNull: ["$size", 0] } } } },
      ]),
      XenDriveUploadSession.countDocuments({ created_at: { $lt: new Date(Date.now() - ABANDONED_AFTER_MS) } }),
      FileRecord.aggregate<{ n: number }>([
        { $match: { bucket: "private" } },
        { $lookup: { from: "users", localField: "uploadedBy", foreignField: "_id", as: "owner" } },
        { $match: { owner: { $size: 0 } } },
        { $count: "n" },
      ]),
    ]);

    const appBytes = new Map(appRows.map((r) => [String(r._id), r.bytes]));
    let used = 0;
    const people = (users as any[]).map((u) => {
      const stored = usage.get(String(u._id)) ?? { fileCount: 0, spaceUsed: 0 };
      used += stored.spaceUsed;
      return {
        _id: String(u._id),
        username: u.username ?? "",
        avatar: u.avatar || "/avatars/default-avatar.png",
        used: stored.spaceUsed,
        files: stored.fileCount,
        appBytes: appBytes.get(String(u._id)) ?? 0,
      };
    });
    people.sort((a, b) => b.used - a.used);

    const report: AdminStorageReport = {
      used,
      byApp,
      top: people.slice(0, 10),
      housekeeping: { abandonedUploads: abandoned, orphanedFiles: orphaned[0]?.n ?? 0 },
    };
    res.json({ status: true, message: "", data: { report } });
  });

  // One person's private files, largest first: names, sizes and where they are. Deliberately no link and no storage key,
  // so an admin can see what takes up space without being able to open it.
  app.get(
    "/api/admin/users/:userId/files",
    ...admin,
    validateParams(adminUserIdParamSchema),
    validateQuery(adminUserFilesQuerySchema),
    async (req, res) => {
      const { userId } = adminUserIdParamSchema.parse(req.params);
      const { page = 1, pageSize = 25 } = adminUserFilesQuerySchema.parse(req.query);
      if (!(await User.exists({ _id: userId }))) throw new AppError(404, "User not found");

      const filter = { bucket: "private" as const, uploadedBy: userId };
      const [total, records] = await Promise.all([
        FileRecord.countDocuments(filter),
        FileRecord.find(filter, "name mimeType size createdAt space")
          .sort({ size: -1, _id: -1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize)
          .lean(),
      ]);
      // A XenDrive file's current name (it can be renamed) and whether it is in the Trash are on its XenDrive item.
      const driveItems = await XenDriveFile.find({ _id: { $in: records.map((r) => r._id) } }, "name deleted_at")
        .setOptions({ includeDeleted: true })
        .lean();
      const itemById = new Map(driveItems.map((i) => [String(i._id), i]));

      const items: AdminUserFile[] = records.map((r) => {
        const item = itemById.get(String(r._id));
        const app = r.space.app;
        return {
          _id: String(r._id),
          name: item?.name || r.name || "Unnamed file",
          mimeType: r.mimeType,
          size: r.size,
          createdAt: r.createdAt.toISOString(),
          place: app === "xendrive" ? "My Drive" : (driveSourceApp(app)?.label ?? app),
          inTrash: !!item?.deleted_at,
        };
      });
      const data: Paged<AdminUserFile> = { items, total, page, pageSize };
      res.json({ status: true, message: "", data });
    },
  );
}
