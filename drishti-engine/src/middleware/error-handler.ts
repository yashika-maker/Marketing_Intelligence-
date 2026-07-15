import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { logger } from "../lib/logger.js";
import { isProduction } from "../config/env.js";
import { ValidationError, NotFoundError } from "../lib/errors.js";
import { ScanError } from "../services/scan.js";
import { AIGenerationError } from "../services/ai/types.js";
import { AdapterError, MissingApiKeyError } from "../adapters/types.js";
import { RateLimitedError } from "../services/ingest.js";
import { ClientNotFoundError } from "../services/scoring.js";

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let status = 500;
  let message = "Internal server error";
  let details: unknown;

  if (err instanceof ZodError) {
    status = 400;
    message = "Validation failed";
    details = err.flatten();
  } else if (err instanceof ValidationError) {
    status = 400;
    message = err.message;
    details = err.details;
  } else if (err instanceof NotFoundError || err instanceof ClientNotFoundError) {
    status = 404;
    message = err.message;
  } else if (err instanceof MissingApiKeyError) {
    status = 422;
    message = err.message;
  } else if (err instanceof RateLimitedError) {
    status = 429;
    message = err.message;
  } else if (err instanceof ScanError) {
    status = err.reason === "invalid_url" ? 400 : 502;
    message = err.message;
  } else if (err instanceof AdapterError || err instanceof AIGenerationError) {
    status = 502;
    message = err.message;
  } else if (err instanceof Error) {
    message = isProduction ? message : err.message;
  }

  logger.error({ err, status, path: req.path, method: req.method }, message);

  res.status(status).json({
    error: message,
    ...(details ? { details } : {}),
  });
};
