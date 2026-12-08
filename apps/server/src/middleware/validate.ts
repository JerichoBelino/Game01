import type { ZodTypeAny, z } from 'zod';
import type { Request } from 'express';

export function body<S extends ZodTypeAny>(req: Request, schema: S): z.infer<S> {
  return schema.parse(req.body ?? {});
}
