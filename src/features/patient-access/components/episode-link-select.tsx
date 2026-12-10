import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/forms/form-field';
import { NativeSelect } from '@/components/ui/native-select';
import type { Schemas } from '@/lib/api/schema';
import { useEpisodeText } from '../hooks/use-episode-text';
import { usePatientEpisodes } from '../hooks/use-patient-links';

type EpisodeRef = Schemas['EpisodeRef'];

/**
 * Optional link of a visit to the patient's active pregnancy or IVF cycle (requirement 3.4).
 * Only the link is stored; the IVF and pregnancy modules themselves are out of Phase 1 scope.
 * Renders nothing when the patient has no linkable episode.
 */
export function EpisodeLinkSelect({
  patientId,
  value,
  onChange,
  error,
}: {
  patientId: string | null;
  value: EpisodeRef | null;
  onChange: (episode: EpisodeRef | null) => void;
  error?: string | undefined;
}) {
  const { t } = useTranslation();
  const text = useEpisodeText();
  const episodes = usePatientEpisodes(patientId);
  const items = episodes.data?.items ?? [];
  if (!items.length) return null;
  const key = (e: EpisodeRef) => `${e.type}:${e.id}`;
  return (
    <FormField
      label={t('patients.episodes.label')}
      hint={t('patients.episodes.hint')}
      error={error}
    >
      <NativeSelect
        data-testid="episode-link"
        value={value ? key(value) : ''}
        onChange={(e) => onChange(items.find((i) => key(i) === e.target.value) ?? null)}
      >
        <option value="">{t('patients.episodes.none')}</option>
        {items.map((e) => (
          <option key={key(e)} value={key(e)}>
            {text(e)}
          </option>
        ))}
      </NativeSelect>
    </FormField>
  );
}
