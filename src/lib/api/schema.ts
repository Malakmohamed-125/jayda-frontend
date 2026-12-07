import type { components, paths } from '@/generated/openapi/api-types';

/** Convenience aliases over the generated (provisional) OpenAPI types. Never hand-edit generated files. */
export type Schemas = components['schemas'];
export type ApiPaths = paths;
export type Problem = Schemas['Problem'];
export type ErrorCode = Schemas['ErrorCode'];
export type FieldError = Schemas['FieldError'];
