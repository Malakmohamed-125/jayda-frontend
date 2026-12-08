import * as validators from '@/generated/form-validators/validators';
import type { FormValidator } from '@/generated/form-validators/validators';
import type { Schemas } from '@/lib/api/schema';

export type Widget = 'text' | 'textarea' | 'number' | 'radio' | 'yesno' | 'checkbox' | 'datetime';
export interface FieldOption {
  value: string | number | boolean;
  labelAr: string;
  labelEn: string;
}
export interface FieldDef {
  labelAr: string;
  labelEn: string;
  widget: Widget;
  options?: FieldOption[];
}
export interface SectionDef {
  titleAr: string;
  titleEn: string;
  fields: string[];
}
export interface ScoreDef {
  id: string;
  labelAr: string;
  labelEn: string;
  fields: string[];
  max: number;
}
export interface UiSchema {
  sections: SectionDef[];
  fields: Record<string, FieldDef>;
  scores: ScoreDef[];
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * The uiSchema arrives as untyped JSON from the server. Read it defensively: anything that does
 * not match the expected shape is dropped rather than rendered.
 */
export function readUiSchema(template: Schemas['FormTemplate']): UiSchema {
  const raw = template.uiSchema;
  const fieldsRaw = isObj(raw.fields) ? raw.fields : {};
  const fields: Record<string, FieldDef> = {};
  Object.entries(fieldsRaw).forEach(([key, value]) => {
    if (!isObj(value) || typeof value.widget !== 'string') return;
    fields[key] = {
      labelAr: typeof value.labelAr === 'string' ? value.labelAr : key,
      labelEn: typeof value.labelEn === 'string' ? value.labelEn : key,
      widget: value.widget as Widget,
      options: Array.isArray(value.options) ? (value.options as FieldOption[]) : undefined,
    };
  });
  const sections = (Array.isArray(raw.sections) ? raw.sections : []).filter(isObj).map((s) => ({
    titleAr: typeof s.titleAr === 'string' ? s.titleAr : '',
    titleEn: typeof s.titleEn === 'string' ? s.titleEn : '',
    fields: (Array.isArray(s.fields) ? s.fields : []).filter(
      (f): f is string => typeof f === 'string' && f in fields,
    ),
  }));
  const scores = (Array.isArray(raw.scores) ? raw.scores : []).filter(isObj).map((s) => ({
    id: String(s.id),
    labelAr: typeof s.labelAr === 'string' ? s.labelAr : '',
    labelEn: typeof s.labelEn === 'string' ? s.labelEn : '',
    fields: (Array.isArray(s.fields) ? s.fields : []).filter(
      (f): f is string => typeof f === 'string',
    ),
    max: typeof s.max === 'number' ? s.max : 0,
  }));
  return { sections, fields, scores };
}

export function requiredFields(template: Schemas['FormTemplate']): string[] {
  const req = template.jsonSchema.required;
  return Array.isArray(req) ? req.filter((r): r is string => typeof r === 'string') : [];
}

/** Precompiled (CSP-safe, no eval) validator for a template version, or null if none was generated. */
export function validatorFor(code: string, version: number): FormValidator | null {
  const name = `${code}_v${version}`;
  const table = validators as unknown as Record<string, FormValidator | undefined>;
  return table[name] ?? null;
}

/** Field-level error codes from the generated validator, keyed by top-level field. */
export function validatePayload(
  code: string,
  version: number,
  payload: Record<string, unknown>,
): Record<string, string> {
  const validate = validatorFor(code, version);
  if (!validate) return { _form: 'invalid' };
  if (validate(payload)) return {};
  const result: Record<string, string> = {};
  (validate.errors ?? []).forEach((e) => {
    const field =
      e.keyword === 'required' && typeof e.params.missingProperty === 'string'
        ? e.params.missingProperty
        : (e.instancePath.split('/')[1] ?? '_form');
    if (result[field]) return;
    result[field] =
      e.keyword === 'required' || e.keyword === 'const'
        ? 'required'
        : e.keyword === 'maxLength'
          ? 'too_long'
          : e.keyword === 'minLength'
            ? 'required'
            : e.keyword === 'minimum' || e.keyword === 'maximum'
              ? 'out_of_range'
              : e.keyword === 'pattern'
                ? 'invalid_format'
                : 'invalid';
  });
  return result;
}

/** Sum of numeric answers for a score; null until every input is answered. */
export function scoreTotal(score: ScoreDef, payload: Record<string, unknown>): number | null {
  let total = 0;
  for (const field of score.fields) {
    const v = payload[field];
    if (typeof v !== 'number') return null;
    total += v;
  }
  return total;
}
