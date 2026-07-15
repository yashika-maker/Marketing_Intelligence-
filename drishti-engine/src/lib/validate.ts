import type { RequestHandler } from "express";
import type { ZodSchema } from "zod";

/** Parses req.body against a schema, replacing it with the parsed (and
 * defaulted/coerced) value. Validation failures flow to the central error
 * handler as a ZodError -> 400. */
export function validateBody<T>(schema: ZodSchema<T>): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(result.error);
      return;
    }
    req.body = result.data;
    next();
  };
}
