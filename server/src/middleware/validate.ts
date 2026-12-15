import type { RequestHandler } from "express";
import type { z } from "zod";

import { ValidationError } from "../lib/errors.js";

type Schemas = {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
};

/** Turns Zod issues into `details.fields` (PRD §7.1): one message per field. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    if (issue.code === "unrecognized_keys") {
      for (const key of issue.keys) {
        fields[[...issue.path, key].join(".")] ??= "Unknown field";
      }
      continue;
    }
    fields[issue.path.join(".") || "_"] ??= issue.message;
  }
  return fields;
}

/**
 * Parses body, query and params with strict Zod schemas (PRD §6) and
 * replaces them with the parsed values, so handlers only see clean input.
 * Any problem is a `422 VALIDATION_ERROR` listing every bad field.
 */
export function validate(schemas: Schemas): RequestHandler {
  return (req, _res, next) => {
    const fields: Record<string, string> = {};
    for (const part of ["body", "query", "params"] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) {
        // Express 5 exposes `req.query` as a getter, so define it instead.
        Object.defineProperty(req, part, {
          value: result.data,
          writable: true,
          configurable: true,
          enumerable: true,
        });
      } else {
        Object.assign(fields, fieldErrors(result.error));
      }
    }
    if (Object.keys(fields).length > 0) throw new ValidationError(fields);
    next();
  };
}
