// GENERATED. Do not edit.
export interface FormValidatorError {
  instancePath: string;
  keyword: string;
  params: Record<string, unknown>;
}
export interface FormValidator {
  (data: unknown): boolean;
  errors?: FormValidatorError[] | null;
}
export declare const admission_rules_v1: FormValidator;
export declare const consent_anesthesia_v1: FormValidator;
export declare const consent_refusal_v1: FormValidator;
export declare const consent_surgical_v1: FormValidator;
export declare const intraop_anesthesia_v1: FormValidator;
export declare const pre_anesthesia_v1: FormValidator;
export declare const preop_checklist_v1: FormValidator;
