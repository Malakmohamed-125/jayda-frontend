/**
 * Public surface of Clinical Care for other features (e.g. Outpatient "my day").
 * Other features import from here only, never from internal folders.
 */
export { OpenConsultationButton } from './components/open-consultation-button';
export { ClinicalToday } from './components/today-section';
export { registerClinicalDraftSenders } from './api/offline-senders';
