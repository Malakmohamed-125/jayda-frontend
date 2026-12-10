/**
 * Public surface of the Patient Access feature for other features (e.g. Outpatient).
 * Other features import from here only, never from internal folders.
 */
export { PatientPicker } from './components/patient-picker';
export { PatientStatusBadges } from './components/patient-status-badges';
export { patientKeys } from './api/patient-query-keys';
export { usePatient } from './hooks/use-patient-queries';
export { patientDisplayName } from './utils/display';
export type { Patient } from './types/patient.types';
export { RegisterNewbornButton } from './components/register-newborn-button';
export { PatientFrontDoor } from './components/patient-front-door';
export { EpisodeLinkSelect } from './components/episode-link-select';
export { useEpisodeText } from './hooks/use-episode-text';
export { useRelatedPersons } from './hooks/use-patient-queries';
