import { useTranslation } from 'react-i18next';
import type { Schemas } from '@/lib/api/schema';

type EpisodeRef = Schemas['EpisodeRef'];

/** Display text of a linked episode (pregnancy or IVF cycle). */
export function useEpisodeText() {
  const { t } = useTranslation();
  return (e: EpisodeRef | null | undefined) =>
    e ? t(`patients.episodes.${e.type}`, { detail: e.label ?? e.id }) : '—';
}
