import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../middleware/async-handler.js";
import { requireClient } from "../middleware/client-scope.js";
import { runScanForClient, listScanRuns } from "../services/monitoring.js";

export const scanRunsRouter = Router({ mergeParams: true });
scanRunsRouter.use(requireClient);

const triggerQuerySchema = z.object({
  rescore: z
    .string()
    .optional()
    .transform((v) => v !== "false"),
});

// POST /api/clients/:clientId/scan-runs — on-demand scan (+ rescore by default).
scanRunsRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const { rescore } = triggerQuerySchema.parse(req.query);
    const summary = await runScanForClient(req.params.clientId!, "on_demand", { rescore });
    res.status(201).json(summary);
  })
);

scanRunsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const runs = await listScanRuns(req.params.clientId!);
    res.json(runs);
  })
);
