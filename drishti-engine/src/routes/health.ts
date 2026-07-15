import { Router } from "express";
import { dbKind } from "../db/client.js";
import { usingMockAI } from "../config/env.js";

export const healthRouter = Router();

healthRouter.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    time: new Date().toISOString(),
    db: dbKind,
    aiProvider: usingMockAI ? "mock" : "claude",
  });
});
