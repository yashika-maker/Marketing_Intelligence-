import type { Request, Response, NextFunction } from "express";
import { NotFoundError, ValidationError } from "../lib/errors.js";
import { clientExists } from "../services/monitoring.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validates :clientId is a well-formed UUID and refers to a real client.
 *
 * This is NOT auth, and it's not full per-user scoping — it's the narrowest
 * thing that lets every other route assume a valid client. Real per-user
 * scoping (session -> userId -> "does this user own this client?") is the
 * backend/auth track's item; when it lands, this is where it plugs in:
 *
 *   const client = await getClient(clientId);
 *   if (client.ownerId !== req.userId) throw new NotFoundError(...); // 404,
 *   // not 403 — don't confirm a client id exists to someone who doesn't own it.
 */
export async function requireClient(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const { clientId } = req.params;
  if (!clientId || !UUID_RE.test(clientId)) {
    next(new ValidationError("clientId must be a valid UUID"));
    return;
  }
  const exists = await clientExists(clientId);
  if (!exists) {
    next(new NotFoundError(`Client ${clientId} not found`));
    return;
  }
  next();
}
