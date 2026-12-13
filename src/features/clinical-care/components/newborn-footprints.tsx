import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MutationOutcomeAlert } from '@/components/feedback/mutation-outcome-alert';
import type { Schemas } from '@/lib/api/schema';
import { attachNewbornFootprint } from '../api/clinical.api';
import { clinicalKeys } from '../api/clinical-query-keys';
import { useClinicalCommand } from '../hooks/use-clinical-command';
import { useFileImage } from '../hooks/use-file-image';
import { ClinicalFileField, FileActions } from './clinical-files';

type Side = 'right' | 'left';

function FootprintThumb({ side, file }: { side: Side; file: Schemas['ClinicalFile'] }) {
  const { t } = useTranslation();
  const image = useFileImage(file.id);
  return (
    <span className="inline-flex flex-col items-center gap-1">
      {image.status === 'ready' ? (
        <img
          src={image.url}
          alt={t(`clinical.obstetrics.footprint.${side}`)}
          className="h-24 w-auto rounded border border-slate-200 bg-white object-contain"
          data-testid={`footprint-thumb-${side}`}
        />
      ) : (
        <span
          className="flex h-24 w-20 items-center justify-center rounded border border-dashed border-slate-300 p-1 text-center text-xs text-slate-500"
          data-testid={`footprint-thumb-${side}`}
          data-state={image.status}
        >
          {image.status === 'unavailable' ? t('clinical.files.unavailableShort') : '…'}
        </span>
      )}
      <FileActions file={file} />
    </span>
  );
}

/** Attaches a footprint image to a newborn already recorded (one side). */
function AttachFootprint({
  side,
  newbornId,
  motherId,
}: {
  side: Side;
  newbornId: string;
  motherId: string;
}) {
  const [file, setFile] = useState<Schemas['ClinicalFile'] | null>(null);
  const command = useClinicalCommand({
    run: (body: { side: Side; fileId: string }, key) =>
      attachNewbornFootprint(newbornId, body, key),
    invalidate: [clinicalKeys.patient(motherId)],
  });
  return (
    <div className="space-y-1">
      <ClinicalFileField
        purpose="newborn_footprint"
        patientId={motherId}
        value={file}
        capture
        testId={`attach-footprint-${side}`}
        onChange={(stored) => {
          setFile(stored);
          if (stored) void command.submit({ side, fileId: stored.id });
        }}
      />
      <MutationOutcomeAlert outcome={command.outcome} onVerify={() => void command.verify()} />
    </div>
  );
}

/**
 * The newborn's own footprint images on the delivery record (13 Dec, requirement 11).
 * Each image belongs to one newborn only; a missing side shows "Not captured".
 */
export function NewbornFootprints({
  newborn,
  motherId,
  canWrite,
}: {
  newborn: Schemas['Newborn'];
  motherId: string;
  canWrite: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex w-full flex-wrap gap-4 ps-4" data-testid="newborn-footprints">
      {(['right', 'left'] as const).map((side) => {
        const file = side === 'right' ? newborn.footprintRight : newborn.footprintLeft;
        return (
          <div key={side} className="space-y-1" data-testid={`newborn-footprint-${side}`}>
            <p className="text-xs font-medium text-slate-600">
              {t(`clinical.obstetrics.footprint.${side}`)}
            </p>
            {file ? (
              <FootprintThumb side={side} file={file} />
            ) : (
              <>
                <p className="text-xs text-slate-500" data-testid="footprint-not-captured">
                  {t('clinical.obstetrics.footprint.notCaptured')}
                </p>
                {canWrite ? (
                  <AttachFootprint side={side} newbornId={newborn.id} motherId={motherId} />
                ) : null}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
