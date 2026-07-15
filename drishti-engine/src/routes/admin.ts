import { Router } from "express";
import { asyncHandler } from "../middleware/async-handler.js";
import { runScheduledSweep } from "../services/scheduler.js";

// Dev/ops convenience: trigger the same sweep the cron job runs, on demand,
// without waiting for the schedule. Not authenticated — same caveat as
// everywhere else in this scaffold, see middleware/client-scope.ts.
export const adminRouter = Router();

adminRouter.post(
  "/scan-all",
  asyncHandler(async (_req, res) => {
    await runScheduledSweep();
    res.status(202).json({ status: "swept" });
  })
);
