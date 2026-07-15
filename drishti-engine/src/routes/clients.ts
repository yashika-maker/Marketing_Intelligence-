import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../middleware/async-handler.js";
import { requireClient } from "../middleware/client-scope.js";
import { validateBody } from "../lib/validate.js";
import { scanAndGenerateProfile, createClient, getClient, updateClient } from "../services/profile.js";
import { NotFoundError } from "../lib/errors.js";

export const clientsRouter = Router();

const scanBodySchema = z.object({
  url: z.string().min(1, "url is required"),
});

// POST /api/clients/scan — website scan + AI profile generation, unsaved.
// Mirrors the frontend's existing mock POST /api/generate-profile contract.
clientsRouter.post(
  "/scan",
  validateBody(scanBodySchema),
  asyncHandler(async (req, res) => {
    const result = await scanAndGenerateProfile(req.body.url);
    res.json(result);
  })
);

const createClientSchema = z.object({
  url: z.string().min(1),
  businessName: z.string().min(1),
  tagline: z.string().default(""),
  industry: z.string().default(""),
  description: z.string().default(""),
  targetAudience: z.string().default(""),
  tone: z.array(z.string()).default([]),
  keywords: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(100).default(0),
  sourcesScanned: z.number().int().min(0).default(0),
});

function domainFromUrl(input: string): string {
  const withProtocol = /^https?:\/\//i.test(input) ? input : `https://${input}`;
  return new URL(withProtocol).hostname;
}

// POST /api/clients — persist a reviewed/edited profile (the onboarding
// "Continue" step). Real per-user ownership (owner_id) is the auth track's
// item — see middleware/client-scope.ts.
clientsRouter.post(
  "/",
  validateBody(createClientSchema),
  asyncHandler(async (req, res) => {
    const { url, ...rest } = req.body as z.infer<typeof createClientSchema>;
    const client = await createClient({ domain: domainFromUrl(url), ...rest });
    res.status(201).json(client);
  })
);

clientsRouter.get(
  "/:clientId",
  requireClient,
  asyncHandler(async (req, res) => {
    const client = await getClient(req.params.clientId!);
    if (!client) throw new NotFoundError(`Client ${req.params.clientId} not found`);
    res.json(client);
  })
);

const updateClientSchema = z
  .object({
    businessName: z.string().min(1),
    tagline: z.string(),
    industry: z.string(),
    description: z.string(),
    targetAudience: z.string(),
    tone: z.array(z.string()),
    keywords: z.array(z.string()),
    confidence: z.number().min(0).max(100),
  })
  .partial();

clientsRouter.patch(
  "/:clientId",
  requireClient,
  validateBody(updateClientSchema),
  asyncHandler(async (req, res) => {
    const client = await updateClient(req.params.clientId!, req.body);
    res.json(client);
  })
);
