import type { errors as ar } from '../ar/errors';
import type { LocaleShape } from '../shape';

export const errors: LocaleShape<typeof ar> = {
  requestId: 'Support request ID',
  generic: { title: 'Request failed', detail: 'Something went wrong. Please try again.' },
  validation: { title: 'Invalid data', detail: 'Check the highlighted fields.' },
  unauthenticated: { title: 'Session ended', detail: 'Sign in again to continue.' },
  forbidden: { title: 'Not authorized', detail: 'You are not allowed to perform this action.' },
  not_found: { title: 'Not found', detail: 'The requested record does not exist or was removed.' },
  conflict: {
    title: 'Data conflict',
    detail: 'Another user changed this record. Refresh and try again.',
  },
  unprocessable: {
    title: 'Action not possible',
    detail: 'The record state does not allow this action.',
  },
  rate_limited: { title: 'Too many requests', detail: 'Wait a moment and try again.' },
  server: {
    title: 'Server error',
    detail: 'The server failed. Technical details are hidden for security.',
  },
  unavailable: {
    title: 'Service unavailable',
    detail: 'The service is temporarily unavailable. Try again shortly.',
  },
  timeout: { title: 'Request timed out', detail: 'The server did not respond in time.' },
  network: { title: 'Connection failed', detail: 'Check the network connection and try again.' },
  unknown: { title: 'Unknown error', detail: 'An unexpected error occurred.' },
  uncertain: {
    title: 'Outcome unknown',
    detail:
      'The connection dropped after the request was sent, and the server may have completed it. Do not re-enter the data: press "Verify operation outcome" first.',
    verifiedNotApplied: 'Verified: the request was not applied. You can safely submit again.',
    verifyFailed: 'Could not verify now. Try verifying again when the connection is back.',
  },
  codes: {
    VALIDATION_FAILED: 'Invalid data',
    UNAUTHENTICATED: 'Sign-in required',
    SESSION_EXPIRED: 'Session expired',
    FORBIDDEN: 'Not authorized',
    NOT_FOUND: 'Not found',
    DUPLICATE_PATIENT: 'A patient with this national ID is already registered',
    VERSION_CONFLICT: 'Another user changed this record',
    SLOT_UNAVAILABLE: 'This slot is no longer available; it was just booked',
    INVALID_TRANSITION: 'This status change is not allowed',
    PATIENT_NOT_ACTIVE: 'Patient record is not active',
    IDENTITY_NOT_VERIFIED: "Verify the patient's identity first",
    IDEMPOTENCY_KEY_REUSED: 'This request was already submitted',
    RATE_LIMITED: 'Too many requests',
    INTERNAL_ERROR: 'Server error',
    SERVICE_UNAVAILABLE: 'Service unavailable',
    ENCOUNTER_CLOSED: 'This encounter is closed; nothing can be added to it',
    ALLERGY_WARNING:
      'Allergy warning: the patient has a recorded allergy that may conflict with this medication',
    COUNT_NOT_RECONCILED: 'The count is not reconciled or not signed off',
    FORM_LOCKED: 'This form is signed and cannot be edited. Create an amendment instead',
    FORM_HASH_MISMATCH: 'The form content changed before signing. Review it and sign again',
    FORM_INCOMPLETE: 'The form is incomplete',
    DISCHARGE_INCOMPLETE: 'Discharge steps are incomplete',
  },
  field: {
    required: 'This field is required',
    invalid_format: 'Invalid format',
    too_short: 'Value is too short',
    too_long: 'Value is too long',
    out_of_range: 'Value is out of the allowed range',
    not_unique: 'Value is already in use',
    mismatch: 'Value does not match',
    invalid: 'Invalid value',
  },
};
