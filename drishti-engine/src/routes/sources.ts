import { Router } from "express";
import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { db } from "../db/client.js";
import { sources, sourceTypeValues } from "../db/schema.js";
import { getAdapter } from "../adapters/registry.js";
import { encryptSecret } from "../lib/encryption.js";
import { asyncHandler } from "../middleware/async-handler.js";
import { requireClient } from "../middleware/client-scope.js";
import { validateBody } from "../lib/validate.js";
import { ValidationError, NotFoundError } from "../lib/errors.js";

// mergeParams so :clientId from the parent mount (/api/clients/:clientId/sources)
// is visible on req.params here.
export const sourcesRouter = Router({ mergeParams: true });
sourcesRouter.use(requireClient);

/** Never send the encrypted key blob to a client — swap it for a boolean. */
function toPublicSource(row: typeof sources.$inferSelect) {
  const { encryptedApiKey, ...rest } = row;
  return { ...rest, hasKey: encryptedApiKey !== null };
}

sourcesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const rows = await db.select().from(sources).where(eq(sources.clientId, req.params.clientId!));
    res.json(rows.map(toPublicSource));
  })
);

const createSourceSchema = z.object({
  type: z.enum([...sourceTypeValues]),
  value: z.string().min(1, "value is required"),
  apiKey: z.string().min(1).optional(),
});

sourcesRouter.post(
  "/",
  validateBody(createSourceSchema),
  asyncHandler(async (req, res) => {
    const { type, value, apiKey } = req.body as z.infer<typeof createSourceSchema>;
    const adapter = getAdapter(type); // throws if type isn't registered (shouldn't happen — zod already checked)

    if (adapter.gated && !apiKey) {
      throw new ValidationError(`Source type "${type}" is gated and requires an apiKey.`);
    }

    const [row] = await db
      .insert(sources)
      .values({
        clientId: req.params.clientId!,
        type,
        value,
        gated: adapter.gated,
        encryptedApiKey: apiKey ? encryptSecret(apiKey) : null,
        status: "active",
      })
      .returning();

    res.status(201).json(toPublicSource(row!));
  })
);

sourcesRouter.delete(
  "/:sourceId",
  asyncHandler(async (req, res) => {
    const [deleted] = await db
      .delete(sources)
      .where(and(eq(sources.id, req.params.sourceId!), eq(sources.clientId, req.params.clientId!)))
      .returning({ id: sources.id });

    if (!deleted) throw new NotFoundError(`Source ${req.params.sourceId} not found for this client`);
    res.status(204).end();
  })
);
