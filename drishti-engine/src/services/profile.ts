import { eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { clients } from "../db/schema.js";
import { scanWebsite } from "./scan.js";
import { aiProvider } from "./ai/index.js";
import type { GeneratedProfile } from "./ai/types.js";

export interface ScanAndGenerateResult extends GeneratedProfile {
  url: string;
  sourcesScanned: number;
}

/**
 * The onboarding flow: scan a business's website, then generate a client
 * profile from what was found. Does NOT persist — this mirrors the
 * frontend's existing POST /api/generate-profile contract (preview before
 * save). Call createClient() separately once the user confirms.
 */
export async function scanAndGenerateProfile(rawUrl: string): Promise<ScanAndGenerateResult> {
  const scan = await scanWebsite(rawUrl);
  const generated = await aiProvider.generateClientProfile(scan);
  // v1 scans exactly one page (the homepage) — see services/scan.ts for why.
  return { url: scan.url, sourcesScanned: 1, ...generated };
}

export interface CreateClientInput {
  domain: string;
  businessName: string;
  tagline: string;
  industry: string;
  description: string;
  targetAudience: string;
  tone: string[];
  keywords: string[];
  confidence: number;
  sourcesScanned?: number;
}

export async function createClient(input: CreateClientInput) {
  const [row] = await db
    .insert(clients)
    .values({
      domain: input.domain,
      businessName: input.businessName,
      tagline: input.tagline,
      industry: input.industry,
      description: input.description,
      targetAudience: input.targetAudience,
      tone: input.tone,
      keywords: input.keywords,
      confidence: input.confidence,
      sourcesScanned: input.sourcesScanned ?? 0,
    })
    .returning();
  return row!;
}

export async function getClient(clientId: string) {
  return db.query.clients.findFirst({ where: (c, { eq }) => eq(c.id, clientId) });
}

export type UpdateClientInput = Partial<Omit<CreateClientInput, "domain">>;

export async function updateClient(clientId: string, input: UpdateClientInput) {
  const [row] = await db
    .update(clients)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(clients.id, clientId))
    .returning();
  return row;
}
