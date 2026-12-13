import { readFileSync } from 'node:fs';
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';

/**
 * Validates mock request/response pairs against the provisional OpenAPI contract (CHK 21).
 * The same validator will later run against the real backend in Phase 2.
 */
interface OpenApiDoc {
  paths: Record<string, Record<string, unknown>>;
  components: { schemas: Record<string, unknown>; responses: Record<string, unknown> };
}
interface MediaObject {
  schema?: unknown;
}
interface OperationObject {
  operationId: string;
  requestBody?: { content: Record<string, MediaObject> };
  responses: Record<string, { $ref?: string; content?: Record<string, MediaObject> }>;
}

const METHODS = new Set(['get', 'post', 'patch', 'delete', 'put']);

export function loadContract(path = 'src/contracts/openapi.provisional.yaml') {
  const doc = parse(readFileSync(path, 'utf8')) as OpenApiDoc;
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats(ajv);
  ajv.addSchema({ $id: 'contract', components: doc.components });

  const toAjvRef = (schema: unknown): unknown =>
    JSON.parse(JSON.stringify(schema).replaceAll('"#/components/', '"contract#/components/'));

  const routes = Object.entries(doc.paths).map(([template, item]) => ({
    template,
    regex: new RegExp(`^/api${template.replace(/\{[^}]+\}/g, '[^/]+')}$`),
    item,
  }));

  const cache = new Map<string, ValidateFunction>();
  function compile(key: string, schema: unknown): ValidateFunction {
    let fn = cache.get(key);
    if (!fn) {
      fn = ajv.compile(toAjvRef(schema) as object);
      cache.set(key, fn);
    }
    return fn;
  }

  function findOperation(
    method: string,
    pathname: string,
  ): { template: string; op: OperationObject } | null {
    const m = method.toLowerCase();
    for (const route of routes) {
      if (!route.regex.test(pathname)) continue;
      const op = route.item[m];
      if (METHODS.has(m) && op) return { template: route.template, op: op as OperationObject };
    }
    return null;
  }

  function resolveResponse(op: OperationObject, status: number) {
    // `default` covers generic failures (401 session expiry, 5xx) on every operation.
    const entry = op.responses[String(status)] ?? op.responses.default;
    if (!entry) return { declared: false, schema: undefined };
    if (entry.$ref) {
      const name = entry.$ref.split('/').pop() ?? '';
      const resolved = doc.components.responses[name] as { content?: Record<string, MediaObject> };
      return { declared: true, schema: Object.values(resolved.content ?? {})[0]?.schema };
    }
    return { declared: true, schema: Object.values(entry.content ?? {})[0]?.schema };
  }

  return {
    operationCount: routes.reduce(
      (n, r) => n + Object.keys(r.item).filter((k) => METHODS.has(k)).length,
      0,
    ),
    operations(): string[] {
      return routes.flatMap((r) =>
        Object.entries(r.item)
          .filter(([k]) => METHODS.has(k))
          .map(([, op]) => (op as OperationObject).operationId),
      );
    },
    validateExchange(input: {
      method: string;
      pathname: string;
      status: number;
      requestBody: unknown;
      responseBody: unknown;
    }): string[] {
      const errors: string[] = [];
      const found = findOperation(input.method, input.pathname);
      if (!found) return [`${input.method} ${input.pathname}: not in contract`];
      const { op, template } = found;
      const label = `${op.operationId} (${input.method} ${template} → ${String(input.status)})`;
      // Only JSON request bodies are validated; multipart uploads are checked by the handlers.
      const reqSchema = op.requestBody?.content['application/json']?.schema;
      // Deliberately invalid requests (answered 400) are not expected to match the request schema.
      if (reqSchema && input.requestBody !== undefined && input.status !== 400) {
        const validate = compile(`${op.operationId}:req`, reqSchema);
        if (!validate(input.requestBody))
          errors.push(`${label} request: ${ajv.errorsText(validate.errors)}`);
      }
      const { declared, schema } = resolveResponse(op, input.status);
      if (!declared) {
        errors.push(`${label}: status not declared in contract`);
      } else if (schema) {
        const validate = compile(`${op.operationId}:${String(input.status)}`, schema);
        if (!validate(input.responseBody))
          errors.push(`${label} response: ${ajv.errorsText(validate.errors)}`);
      }
      return errors;
    },
    /** Validates a value against a named component schema (e.g. an event payload). */
    validateSchema(name: string, value: unknown): string[] {
      const validate = compile(`schema:${name}`, { $ref: `#/components/schemas/${name}` });
      return validate(value) ? [] : [`${name}: ${ajv.errorsText(validate.errors)}`];
    },
    operationIdFor(method: string, pathname: string): string | null {
      return findOperation(method, pathname)?.op.operationId ?? null;
    },
  };
}
