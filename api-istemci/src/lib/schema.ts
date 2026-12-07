import { draftShape, methodHasBody, type Variable } from './types';
import { interpolate } from './variables';

/** RFC 9110 token characters: what a header name may contain. */
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

/**
 * Builds the form schema for the current variables. Rules are checked on the
 * text *after* `{{variables}}` are filled in, because that is what is sent.
 */
export function requestSchema(vars: Variable[]) {
  return draftShape.superRefine((d, ctx) => {
    const url = d.url.trim();
    if (!url) {
      ctx.addIssue({ code: 'custom', path: ['url'], message: 'Enter a URL' });
    } else {
      const { result, missing } = interpolate(url, vars);
      if (missing.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['url'],
          message: `Unknown variable ${missing.map((m) => `{{${m}}}`).join(', ')}. Add it in the Variables tab.`,
        });
      } else if (!isHttpUrl(result)) {
        ctx.addIssue({ code: 'custom', path: ['url'], message: 'The URL must start with http:// or https://' });
      }
    }

    d.params.forEach((p, i) => {
      if (p.enabled && !p.key.trim() && p.value.trim()) {
        ctx.addIssue({ code: 'custom', path: ['params', i, 'key'], message: 'Name is required' });
      }
    });

    d.headers.forEach((h, i) => {
      if (!h.enabled || (!h.key && !h.value)) return;
      const name = interpolate(h.key.trim(), vars).result;
      if (!name) ctx.addIssue({ code: 'custom', path: ['headers', i, 'key'], message: 'Name is required' });
      else if (!HEADER_NAME.test(name))
        ctx.addIssue({ code: 'custom', path: ['headers', i, 'key'], message: 'Letters, digits and - only' });
    });

    if (d.bodyType === 'json' && methodHasBody(d.method) && d.body.trim()) {
      const error = jsonError(interpolate(d.body, vars).result);
      if (error) ctx.addIssue({ code: 'custom', path: ['body'], message: `Invalid JSON: ${error}` });
    }
  });
}

export function isHttpUrl(text: string): boolean {
  try {
    const u = new URL(text);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname !== '';
  } catch {
    return false;
  }
}

/** `null` when the text is valid JSON, otherwise the parser's message. */
export function jsonError(text: string): string | null {
  try {
    JSON.parse(text);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}
