import { z } from 'zod';

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;
export type Method = (typeof METHODS)[number];

export const BODY_TYPES = ['none', 'json', 'text'] as const;
export type BodyType = (typeof BODY_TYPES)[number];

export const keyValueSchema = z.object({
  key: z.string(),
  value: z.string(),
  enabled: z.boolean(),
});
export type KeyValue = z.infer<typeof keyValueSchema>;

/** The shape of the request form. Validation rules live in `schema.ts`. */
export const draftShape = z.object({
  method: z.enum(METHODS),
  url: z.string(),
  params: z.array(keyValueSchema),
  headers: z.array(keyValueSchema),
  bodyType: z.enum(BODY_TYPES),
  body: z.string(),
});
export type RequestDraft = z.infer<typeof draftShape>;

export const variableSchema = z.object({ key: z.string(), value: z.string() });
export type Variable = z.infer<typeof variableSchema>;

export const historyEntrySchema = z.object({
  id: z.string(),
  at: z.number(),
  request: draftShape,
  status: z.number().nullable(),
  timeMs: z.number().nullable(),
  error: z.string().optional(),
});
export type HistoryEntry = z.infer<typeof historyEntrySchema>;

/** A request after variables were filled in: exactly what goes to `fetch`. */
export interface ResolvedRequest {
  method: Method;
  url: string;
  headers: [string, string][];
  body?: string;
}

export interface ResponseResult {
  status: number;
  statusText: string;
  ok: boolean;
  timeMs: number;
  sizeBytes: number;
  headers: [string, string][];
  body: string;
  contentType: string;
}

export type ErrorKind = 'network' | 'timeout' | 'aborted';

export const emptyRow = (): KeyValue => ({ key: '', value: '', enabled: true });

export const methodHasBody = (m: Method) => m !== 'GET' && m !== 'HEAD';
