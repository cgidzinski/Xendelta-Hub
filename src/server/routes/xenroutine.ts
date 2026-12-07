import { Request, Response } from "express";
import sharp from "sharp";
import { XenRoutine } from "../models/xenRoutine";
import { XenRoutineSettings } from "../models/xenRoutineSettings";
import { User } from "../models/user";
import { authenticateToken } from "../middleware/auth";
import { AuthenticatedRequest } from "../types/AuthenticatedRequest";
import { uploadXenRoutineImages } from "../config/multer";
import { MAX_XENROUTINE_IMAGES } from "../constants";
import { removeAppFiles, signedUrlsFor, storeAppFiles, thumbnailUrlsFor } from "../utils/appFiles";
import { XENROUTINE_SOURCE, removeHistoryPhotos } from "../utils/xenRoutineFiles";
import {
  validate,
  validateParams,
  createXenRoutineSchema,
  updateXenRoutineSchema,
  completeXenRoutineSchema,
  xenRoutineReadingSchema,
  postponeXenRoutineSchema,
  xenRoutineNotificationsSchema,
  xenRoutineSettingsSchema,
  shareXenRoutineSchema,
  xenRoutineIdParamSchema,
  xenRoutineChecklistItemParamSchema,
  xenRoutineChecklistTickSchema,
  xenRoutineMemberParamSchema,
} from "../utils/validation";
import {
  addInterval,
  applyReading,
  isThreshold,
  thresholdDueAt,
  thresholdTarget,
  applyComplete,
  applyPostpone,
  canAct,
  canEdit,
  computeDueStatus,
  doneAheadIndices,
  DEFAULT_REMIND_HOUR,
  effectiveTimezone,
  MAX_HISTORY,
  UNDO_WINDOW_MS,
  type RoutineLike,
} from "../utils/xenRoutine";
import { sendActivityNotices } from "../utils/xenRoutineReminders";
import { PUBLIC_USER_FIELDS, cosmeticsOf } from "../utils/publicUser";
import { addRefused } from "../social/policy";
import { AppError, callerId } from "../utils/http";
import { SocketManager } from "../infrastructure/SocketManager";

const actorName = (req: Request) => (req as AuthenticatedRequest).user!.username;

/**
 * Everyone on the routine hears it changed, plus anyone who just left it (their list has to drop it). Routines are
 * shared, and a tick, a completion or a postponement changes what the other people see, so nothing here is private.
 */
function routineChanged(routine: { members: Array<{ user_id: string }> }, alsoNotify: string[] = []) {
  SocketManager.getInstance().notifyXenRoutineUpdate([...routine.members.map((m) => m.user_id), ...alsoNotify]);
}

// Loads a routine and enforces the permission level in one place; throws the 404/403 otherwise.
async function loadRoutine(req: Request, need: "edit" | "act") {
  const routine = await XenRoutine.findById(req.params.id).exec();
  const uid = callerId(req);
  // 404 (not 403) for strangers so routine ids can't be probed.
  if (!routine || !canAct(routine, uid)) {
    throw new AppError(404, "Routine not found");
  }
  if (need === "edit" && !canEdit(routine, uid)) {
    throw new AppError(403, "Only the owner can do that");
  }
  return routine;
}

const PHOTO_URL_MINUTES = 60;
const IMAGE_MAX_EDGE = 1600;

/** The file's name with the extension of what it was re-encoded to ("IMG_1.heic" → "IMG_1.webp"). */
const renamed = (name: string, ext: string) => `${name.replace(/\.[^.]*$/, "") || "photo"}.${ext}`;

/** Resize to a sensible size, honour EXIF rotation, and re-encode as WebP (GIF stays GIF). */
async function processImage(file: Express.Multer.File): Promise<{ buffer: Buffer; contentType: string; ext: string }> {
  if (file.mimetype === "image/gif") return { buffer: file.buffer, contentType: "image/gif", ext: "gif" };
  const buffer = await sharp(file.buffer)
    .rotate()
    .resize(IMAGE_MAX_EDGE, IMAGE_MAX_EDGE, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  return { buffer, contentType: "image/webp", ext: "webp" };
}

async function serialize(routines: any[], uid: string) {
  const ids = [...new Set(routines.flatMap((r) => r.members.map((m: any) => m.user_id)))];
  const users = await User.find({ _id: { $in: ids } }, PUBLIC_USER_FIELDS)
    .lean()
    .exec();
  const byId = new Map<string, any>(users.map((u: any) => [u._id.toString(), u]));
  const now = new Date();
  // One lookup for every photo on every routine's history, rather than one per entry.
  const fileIds = routines.flatMap((r) =>
    (r.toObject ? r.toObject() : r).history.flatMap((h: any) => (h.images ?? []).map((i: any) => String(i.file_id))),
  );
  const [photoUrls, thumbUrls] = await Promise.all([
    fileIds.length > 0 ? signedUrlsFor(fileIds, PHOTO_URL_MINUTES) : Promise.resolve(new Map<string, string>()),
    fileIds.length > 0 ? thumbnailUrlsFor(fileIds) : Promise.resolve(new Map<string, string>()),
  ]);

  return routines.map((r) => {
    const obj = r.toObject ? r.toObject() : r;
    const mine = obj.members.find((m: any) => m.user_id === uid);
    return {
      _id: obj._id,
      name: obj.name,
      category: obj.category,
      notes: obj.notes,
      checklist: (obj.checklist ?? []).map((c: any) => ({ _id: String(c._id), text: c.text, done: !!c.done })),
      kind: obj.kind ?? "interval",
      interval: obj.interval,
      threshold: isThreshold(obj) ? { ...obj.threshold, target: thresholdTarget(obj.threshold) } : null,
      last_done_at: obj.last_done_at,
      due_at: obj.due_at,
      enabled: obj.enabled,
      archived: !!obj.archived,
      remind_again_days: obj.remind_again_days,
      status: computeDueStatus(obj, now),
      done_ahead_indices: doneAheadIndices(obj),
      is_owner: obj.owner_id === uid,
      my_notifications: mine
        ? {
            muted: mine.muted,
            lead_days: mine.lead_days ?? 1,
            activity: mine.activity !== false,
            remind_hour: mine.remind_hour ?? null,
          }
        : null,
      members: obj.members.map((m: any) => ({
        user_id: m.user_id,
        role: m.role,
        username: byId.get(m.user_id)?.username ?? "Unknown",
        avatar: byId.get(m.user_id)?.avatar ?? null,
        cosmetics: cosmeticsOf(byId.get(m.user_id)),
      })),
      history: [...obj.history].reverse().map(({ undo_state: _undo, ...h }: any) => ({
        ...h,
        // Photos taken when it was marked done; one that has since been deleted from XenDrive is left out.
        ...(h.images
          ? {
              images: h.images
                .map((i: any) => ({
                  file_id: String(i.file_id),
                  url: photoUrls.get(String(i.file_id)),
                  thumbUrl: thumbUrls.get(String(i.file_id)) ?? null,
                }))
                .filter((i: { url?: string }) => !!i.url),
            }
          : {}),
        by_username: byId.get(h.by_user)?.username ?? null,
      })),
    };
  });
}

module.exports = function (app: any) {
  app.use("/api/xenroutine", authenticateToken);

  // Per-user reminder timing. The timezone is the Profile setting; browser_timezone is only
  // the client-reported fallback for people who leave Profile on "follow my browser".
  async function settingsPayload(uid: string) {
    const [settings, user] = await Promise.all([
      XenRoutineSettings.findOne({ user_id: uid }).lean().exec(),
      User.findById(uid, "timezone").lean().exec(),
    ]);
    return {
      remind_hour: settings?.remind_hour ?? DEFAULT_REMIND_HOUR,
      channels: settings?.channels ?? { inapp: true, push: true, email: true },
      browser_timezone: settings?.browser_timezone ?? null,
      profile_timezone: user?.timezone || null,
      timezone: effectiveTimezone(user?.timezone, settings?.browser_timezone),
    };
  }

  app.get("/api/xenroutine/settings", async (req: Request, res: Response) => {
    return res.json({ status: true, message: "", data: { settings: await settingsPayload(callerId(req)) } });
  });

  app.put("/api/xenroutine/settings", validate(xenRoutineSettingsSchema), async (req: Request, res: Response) => {
    const uid = callerId(req);
    const { remind_hour, channels, browser_timezone } = req.body;
    const set: Record<string, unknown> = {};
    if (remind_hour !== undefined) set.remind_hour = remind_hour;
    if (channels !== undefined) set.channels = channels;
    if (browser_timezone !== undefined) set.browser_timezone = browser_timezone;
    await XenRoutineSettings.updateOne(
      { user_id: uid },
      { $set: set, $setOnInsert: { user_id: uid } },
      { upsert: true },
    );
    return res.json({ status: true, message: "Settings saved", data: { settings: await settingsPayload(uid) } });
  });

  app.get("/api/xenroutine/routines", async (req: Request, res: Response) => {
    const uid = callerId(req);
    const routines = await XenRoutine.find({ "members.user_id": uid }).sort({ due_at: 1 }).exec();
    return res.json({ status: true, message: "", data: { routines: await serialize(routines, uid) } });
  });

  app.post("/api/xenroutine/routines", validate(createXenRoutineSchema), async (req: Request, res: Response) => {
    const uid = callerId(req);
    const b = req.body;
    const lastDone = b.last_done_at ? new Date(b.last_done_at) : null;
    const isThresh = b.kind === "threshold";
    const dueAt = isThresh
      ? thresholdDueAt(b.threshold, new Date())
      : b.due_at
        ? new Date(b.due_at)
        : addInterval(lastDone ?? new Date(), b.interval);
    const routine = await XenRoutine.create({
      owner_id: uid,
      name: b.name,
      category: b.category ?? "",
      notes: b.notes ?? "",
      checklist: (b.checklist ?? []).map((c: { text: string }) => ({ text: c.text, done: false })),
      kind: isThresh ? "threshold" : "interval",
      ...(isThresh ? { threshold: b.threshold } : { interval: b.interval }),
      last_done_at: lastDone,
      due_at: dueAt,
      remind_again_days: b.remind_again_days ?? 3,
      members: [{ user_id: uid, role: "owner", remind_hour: b.remind_hour ?? null }],
    });
    const [out] = await serialize([routine], uid);
    routineChanged(routine);
    return res.status(201).json({ status: true, message: "Routine created", data: { routine: out } });
  });

  app.put(
    "/api/xenroutine/routines/:id",
    validateParams(xenRoutineIdParamSchema),
    validate(updateXenRoutineSchema),
    async (req: Request, res: Response) => {
      const routine = await loadRoutine(req, "edit");
      const b = req.body;
      for (const k of ["name", "category", "notes", "interval", "enabled", "remind_again_days"]) {
        if (b[k] !== undefined) routine.set(k, b[k]);
      }
      // Archiving also pauses it (so reminders and the feed leave it alone); restoring brings it back running.
      if (b.archived !== undefined) {
        routine.set("archived", b.archived);
        routine.set("enabled", !b.archived);
      }
      if (b.checklist !== undefined) {
        // A step that is still there keeps its tick; a new one starts unticked; a missing one is gone.
        const ticked = new Map(routine.checklist.map((c: any) => [String(c._id), !!c.done]));
        routine.set(
          "checklist",
          (b.checklist as Array<{ _id?: string; text: string }>).map((c) => ({
            ...(c._id && ticked.has(c._id) ? { _id: c._id, done: ticked.get(c._id) } : { done: false }),
            text: c.text,
          })),
        );
      }
      if (b.threshold !== undefined && isThreshold(routine as any)) {
        const next = { ...(routine as any).toObject().threshold, ...b.threshold };
        routine.set("threshold", next);
        const was = routine.due_at.getTime() <= Date.now();
        routine.due_at = thresholdDueAt(next, new Date(), was ? routine.due_at : undefined);
        if (routine.due_at.getTime() > Date.now()) routine.last_notified_at = null;
      } else if (b.due_at !== undefined && !isThreshold(routine as any)) {
        routine.due_at = new Date(b.due_at);
        routine.last_notified_at = null;
      }
      await routine.save();
      const [out] = await serialize([routine], callerId(req));
      routineChanged(routine);
      return res.json({ status: true, message: "Routine updated", data: { routine: out } });
    },
  );

  app.delete(
    "/api/xenroutine/routines/:id",
    validateParams(xenRoutineIdParamSchema),
    async (req: Request, res: Response) => {
      const routine = await loadRoutine(req, "edit");
      const people: string[] = routine.members.map((m: any) => m.user_id);
      const history = routine.history.map((h: any) => ({ images: h.images }));
      await routine.deleteOne();
      // Their photos go with it (best effort: a storage hiccup must not make the delete fail).
      await removeHistoryPhotos(history).catch((e) => console.error("xenroutine photo cleanup failed:", e));
      SocketManager.getInstance().notifyXenRoutineUpdate(people);
      return res.json({ status: true, message: "Routine deleted" });
    },
  );

  app.post(
    "/api/xenroutine/routines/:id/complete",
    validateParams(xenRoutineIdParamSchema),
    // A "done" can carry photos, so it may arrive as a form; a plain JSON one passes straight through.
    uploadXenRoutineImages.array("images", MAX_XENROUTINE_IMAGES),
    validate(completeXenRoutineSchema),
    async (req: Request, res: Response) => {
      // Photos stored for this request, so a failure afterwards can take them back out.
      let stored: Array<{ _id: unknown }> = [];
      let saved = false;
      try {
        const routine = await loadRoutine(req, "act");
        // A view that was open while the schedule moved (another device, a sharer) could
        // otherwise complete a different occurrence than the one on screen.
        if (req.body.expected_due_at && new Date(req.body.expected_due_at).getTime() !== routine.due_at.getTime()) {
          throw new AppError(409, "This routine changed. Refresh and try again.");
        }
        // Resize every photo first, so one unreadable file fails the request before anything is stored.
        const files = (req.files as Express.Multer.File[] | undefined) ?? [];
        const processed = await Promise.all(
          files.map(async (file) => {
            try {
              const image = await processImage(file);
              return { buffer: image.buffer, mimeType: image.contentType, name: renamed(file.originalname, image.ext) };
            } catch {
              // Most likely a HEIC this server can't decode; say what to do rather than failing silently.
              throw new AppError(400, `Couldn't read "${file.originalname}". Try a JPEG or PNG.`);
            }
          }),
        );
        // Stored as private XenDrive files owned by the person (tagged to this routine); all or nothing.
        stored = await storeAppFiles(callerId(req), { app: XENROUTINE_SOURCE, ref: String(routine._id) }, processed);

        const before = routine.history.map((h: any) => ({ images: h.images }));
        const patch = applyComplete(routine.toObject() as unknown as RoutineLike, {
          by: callerId(req),
          now: new Date(),
          doneAt: req.body.done_at ? new Date(req.body.done_at) : undefined,
          note: req.body.note,
          occurrence: req.body.occurrence,
          reading: req.body.reading,
          images: stored.map((f) => ({ file_id: f._id, uploaded_by: callerId(req) })),
        });
        routine.set(patch);
        await routine.save();
        saved = true;
        // History keeps only the latest MAX_HISTORY entries; the photos on the ones that fell off go too.
        const dropped = Math.max(0, before.length + 1 - MAX_HISTORY);
        if (dropped > 0) {
          await removeHistoryPhotos(before.slice(0, dropped)).catch((e) =>
            console.error("xenroutine photo cleanup failed:", e),
          );
        }
        const [out] = await serialize([routine], callerId(req));
        routineChanged(routine);
        void sendActivityNotices(routine, callerId(req), actorName(req), `marked "${routine.name}" as done`);
        return res.json({ status: true, message: "Marked as done", data: { routine: out } });
      } catch (e) {
        // Anything that went wrong before the routine was saved leaves no photos behind.
        if (!saved && stored.length > 0)
          await removeAppFiles(stored.map((f) => f._id as string)).catch(() => undefined);
        // A deliberate refusal (a photo that can't be read) says why; anything else is logged by the global handler.
        throw e;
      }
    },
  );

  // Take back the latest "done" (the caller's own, within UNDO_WINDOW_MS, and still the newest thing in the history):
  // the schedule and ticks go back to how they were, and its photos and history entry are removed.
  app.post(
    "/api/xenroutine/routines/:id/undo",
    validateParams(xenRoutineIdParamSchema),
    async (req: Request, res: Response) => {
      const routine = await loadRoutine(req, "act");
      const last = routine.history[routine.history.length - 1] as any;
      const undo = last?.undo_state;
      if (
        !last ||
        last.action !== "done" ||
        !undo ||
        last.by_user !== callerId(req) ||
        Date.now() - new Date(last.at).getTime() > UNDO_WINDOW_MS
      ) {
        throw new AppError(409, "That can't be undone any more");
      }
      const ticked = new Set<string>(undo.checklist_done ?? []);
      if (undo.threshold_last_done !== undefined && (routine as any).threshold) {
        routine.set("threshold", {
          ...(routine as any).toObject().threshold,
          last_done_value: undo.threshold_last_done,
          current_value: undo.threshold_current ?? undo.threshold_last_done,
        });
      }
      routine.set({
        last_done_at: undo.last_done_at ?? null,
        due_at: undo.due_at,
        last_notified_at: undo.last_notified_at ?? null,
        done_ahead: undo.done_ahead ?? [],
        history: routine.history.slice(0, -1),
      });
      // The steps that were ticked when it was marked done are ticked again (completing had cleared them all).
      if (routine.checklist.length > 0 && ticked.size > 0) {
        routine.set(
          "checklist",
          routine.checklist.map((c: any) => ({ _id: c._id, text: c.text, done: ticked.has(String(c._id)) })),
        );
      }
      await routine.save();
      await removeHistoryPhotos([{ images: last.images }]).catch((e) =>
        console.error("xenroutine photo cleanup failed:", e),
      );
      const [out] = await serialize([routine], callerId(req));
      routineChanged(routine);
      return res.json({ status: true, message: "Undone", data: { routine: out } });
    },
  );

  // Tick or untick one step for the occurrence that is due now. Anyone on the routine may (not just the owner), and it
  // is one atomic update, so two people ticking different steps at once can't undo each other.
  app.put(
    "/api/xenroutine/routines/:id/checklist/:itemId",
    validateParams(xenRoutineChecklistItemParamSchema),
    validate(xenRoutineChecklistTickSchema),
    async (req: Request, res: Response) => {
      const routine = await loadRoutine(req, "act");
      const result = await XenRoutine.updateOne(
        { _id: routine._id, "checklist._id": req.params.itemId },
        { $set: { "checklist.$.done": req.body.done } },
      );
      if (result.matchedCount === 0) throw new AppError(404, "Step not found");
      const fresh = await XenRoutine.findById(routine._id).exec();
      const [out] = await serialize([fresh], callerId(req));
      // Anyone else looking at the routine sees the tick too (the tick is shared, not per person).
      if (fresh) routineChanged(fresh);
      return res.json({ status: true, message: "Saved", data: { routine: out } });
    },
  );

  // Log a reading on a threshold routine (the odometer, the hour meter). Reaching the target makes it due.
  app.post(
    "/api/xenroutine/routines/:id/reading",
    validateParams(xenRoutineIdParamSchema),
    validate(xenRoutineReadingSchema),
    async (req: Request, res: Response) => {
      const routine = await loadRoutine(req, "act");
      if (!isThreshold(routine as any)) throw new AppError(400, "This routine doesn't track a reading");
      routine.set(
        applyReading(routine.toObject() as unknown as RoutineLike, { value: req.body.value, now: new Date() }),
      );
      await routine.save();
      const [out] = await serialize([routine], callerId(req));
      routineChanged(routine);
      return res.json({ status: true, message: "Reading saved", data: { routine: out } });
    },
  );

  app.post(
    "/api/xenroutine/routines/:id/postpone",
    validateParams(xenRoutineIdParamSchema),
    validate(postponeXenRoutineSchema),
    async (req: Request, res: Response) => {
      const routine = await loadRoutine(req, "act");
      if (isThreshold(routine as any)) throw new AppError(400, "A reading-based routine can't be postponed");
      const now = new Date();
      const until = req.body.until ? new Date(req.body.until) : undefined;
      if (until && until.getTime() <= now.getTime()) throw new AppError(400, "Pick a date in the future");
      const patch = applyPostpone(routine.toObject() as unknown as RoutineLike, {
        by: callerId(req),
        now,
        days: req.body.days,
        until,
        note: req.body.note,
      });
      routine.set(patch);
      await routine.save();
      const [out] = await serialize([routine], callerId(req));
      routineChanged(routine);
      void sendActivityNotices(
        routine,
        callerId(req),
        actorName(req),
        `postponed "${routine.name}" to ${routine.due_at.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`,
      );
      return res.json({ status: true, message: "Postponed", data: { routine: out } });
    },
  );

  // My own notification options for this routine (works for owner and sharers alike).
  app.put(
    "/api/xenroutine/routines/:id/notifications",
    validateParams(xenRoutineIdParamSchema),
    validate(xenRoutineNotificationsSchema),
    async (req: Request, res: Response) => {
      const routine = await loadRoutine(req, "act");
      const me = routine.members.find((m: any) => m.user_id === callerId(req));
      if (!me) throw new AppError(404, "Routine not found");
      if (req.body.muted !== undefined) me.muted = req.body.muted;
      if (req.body.lead_days !== undefined) me.lead_days = req.body.lead_days;
      if (req.body.activity !== undefined) me.activity = req.body.activity;
      if (req.body.remind_hour !== undefined) me.remind_hour = req.body.remind_hour;
      // Routine-wide, not per member: one nag cadence for everyone on the routine.
      if (req.body.remind_again_days !== undefined) routine.remind_again_days = req.body.remind_again_days;
      await routine.save();
      const [out] = await serialize([routine], callerId(req));
      // remind_again_days is routine-wide, so the others have something new to read; my own options are mine.
      routineChanged(routine);
      return res.json({ status: true, message: "Notification options saved", data: { routine: out } });
    },
  );

  app.post(
    "/api/xenroutine/routines/:id/share",
    validateParams(xenRoutineIdParamSchema),
    validate(shareXenRoutineSchema),
    async (req: Request, res: Response) => {
      const routine = await loadRoutine(req, "edit");
      if (await addRefused(res, callerId(req), req.body.userIds)) return;
      const existing = new Set(routine.members.map((m: any) => m.user_id));
      const users = await User.find({ _id: { $in: req.body.userIds } }, "_id")
        .lean()
        .exec();
      for (const u of users) {
        const id = u._id.toString();
        if (!existing.has(id)) routine.members.push({ user_id: id, role: "editor" });
      }
      await routine.save();
      const [out] = await serialize([routine], callerId(req));
      routineChanged(routine);
      return res.json({ status: true, message: "Shared", data: { routine: out } });
    },
  );

  // Owner removes anyone; a sharer may remove only themselves. The owner cannot be removed.
  app.delete(
    "/api/xenroutine/routines/:id/share/:userId",
    validateParams(xenRoutineMemberParamSchema),
    async (req: Request, res: Response) => {
      const routine = await loadRoutine(req, "act");
      const uid = callerId(req);
      const target = req.params.userId as string;
      if (target === routine.owner_id) throw new AppError(400, "The owner cannot be removed");
      if (!canEdit(routine, uid) && target !== uid) throw new AppError(403, "Only the owner can remove others");
      routine.set(
        "members",
        routine.members.filter((m: any) => m.user_id !== target),
      );
      await routine.save();
      const stillIn = routine.members.some((m: any) => m.user_id === uid);
      routineChanged(routine, [target]);
      return res.json({
        status: true,
        message: "Removed",
        data: stillIn ? { routine: (await serialize([routine], uid))[0] } : {},
      });
    },
  );
};
