import express, { type Express } from "express";
import cors from "cors";
import { pinoHttp } from "pino-http";
import { logger } from "./lib/logger.js";
import { NotFoundError } from "./lib/errors.js";
import { errorHandler } from "./middleware/error-handler.js";
import { healthRouter } from "./routes/health.js";
import { clientsRouter } from "./routes/clients.js";
import { sourcesRouter } from "./routes/sources.js";
import { scanRunsRouter } from "./routes/scan-runs.js";
import { recommendationsRouter } from "./routes/recommendations.js";
import { adminRouter } from "./routes/admin.js";

export function createApp(): Express {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: "1mb" }));
  app.use(pinoHttp({ logger }));

  app.use(healthRouter);
  app.use("/api/clients", clientsRouter);
  app.use("/api/clients/:clientId/sources", sourcesRouter);
  app.use("/api/clients/:clientId/scan-runs", scanRunsRouter);
  app.use("/api/clients/:clientId/recommendations", recommendationsRouter);
  app.use("/api/admin", adminRouter);

  app.use((req, _res, next) => {
    next(new NotFoundError(`No route: ${req.method} ${req.path}`));
  });
  app.use(errorHandler);

  return app;
}
