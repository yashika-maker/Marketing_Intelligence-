import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../middleware/async-handler.js";
import { requireClient } from "../middleware/client-scope.js";
import { validateBody } from "../lib/validate.js";
import { listRecommendations, updateRecommendationStatus } from "../services/scoring.js";
import { NotFoundError } from "../lib/errors.js";
import { recommendationStatusValues } from "../db/schema.js";

export const recommendationsRouter = Router({ mergeParams: true });
recommendationsRouter.use(requireClient);

const listQuerySchema = z.object({
  status: z.enum([...recommendationStatusValues]).optional(),
});

recommendationsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const { status } = listQuerySchema.parse(req.query);
    const rows = await listRecommendations(req.params.clientId!, { status });
    res.json(rows);
  })
);

const updateStatusSchema = z.object({
  status: z.enum([...recommendationStatusValues]),
});

recommendationsRouter.patch(
  "/:recommendationId",
  validateBody(updateStatusSchema),
  asyncHandler(async (req, res) => {
    const row = await updateRecommendationStatus(
      req.params.clientId!,
      req.params.recommendationId!,
      req.body.status
    );
    if (!row) throw new NotFoundError(`Recommendation ${req.params.recommendationId} not found`);
    res.json(row);
  })
);
