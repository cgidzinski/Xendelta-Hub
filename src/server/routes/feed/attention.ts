import type { Application, Request, Response } from "express";
import { authenticateToken } from "../../middleware/auth";
import { callerId } from "../../utils/http";
import { readAttention } from "../../feed/attention";
import { readTotals } from "../../feed/totals";

async function readAttentionWithTotals(userId: string, today?: string) {
  const [attention, totals] = await Promise.all([
    readAttention(userId, undefined, undefined, { today }),
    readTotals(userId),
  ]);
  return { ...attention, totals };
}

export function registerAttentionRoutes(app: Application) {
  // GET /api/feed/attention - what is waiting on the caller, plus per-app counts for the pinned-app badges
  app.get("/api/feed/attention", authenticateToken, async (req: Request, res: Response) => {
    // The caller's calendar day, for cards that depend on it (today's meal). Anything else is ignored.
    const today =
      typeof req.query.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.today) ? req.query.today : undefined;
    res.json({ status: true, message: "", data: await readAttentionWithTotals(callerId(req), today) });
  });
}
