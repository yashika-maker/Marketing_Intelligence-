import { env, usingMockAI } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import { mockAIProvider } from "./mock-provider.js";
import { claudeAIProvider } from "./claude-provider.js";
import type { AIProvider } from "./types.js";

export const aiProvider: AIProvider = usingMockAI ? mockAIProvider : claudeAIProvider;

logger.info(
  { provider: aiProvider.name, model: usingMockAI ? undefined : env.ANTHROPIC_MODEL },
  usingMockAI
    ? "AI provider: mock (set ANTHROPIC_API_KEY to use real Claude calls)"
    : "AI provider: Claude"
);

export * from "./types.js";
