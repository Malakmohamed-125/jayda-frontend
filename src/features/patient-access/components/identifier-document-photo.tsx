import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { useWatch, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { prepareDocumentImage } from '@/lib/images/prepare-document-image';
import type { PatientFormInput, PatientFormValues } from '../schemas/patient.schema';

type PatientForm = UseFormReturn<PatientFormInput, unknown, PatientFormValues>;

/**
 * Photo of an identifier's document (CL-05, provisional): "Take photo" opens the rear camera on
 * a phone or tablet, "Choose from photos" opens the photo library or file picker. The image is
 * downscaled on the device before it is saved with the patient.
 */
export function IdentifierDocumentPhoto({ form, index }: { form: PatientForm; index: number }) {
  const { t } = useTranslation();
  const name = `identifiers.${index}.documentImage` as const;
  const image = useWatch({ control: form.control, name });
  const cameraInput = useRef<HTMLInputElement>(null);
  const libraryInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    const result = await prepareDocumentImage(file);
    setBusy(false);
    if (result.ok) {
      form.setValue(name, result.dataUrl, { shouldDirty: true });
    } else {
      setError(t(`patients.identifierPhoto.errors.${result.error}`));
    }
  };

  const errorId = `identifier-photo-${index}-error`;
  return (
    <div className="col-span-full space-y-2" data-testid={`identifier-photo-${index}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          aria-describedby={error ? errorId : undefined}
          onClick={() => cameraInput.current?.click()}
        >
          <Camera aria-hidden="true" />
          {t('patients.identifierPhoto.take')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          aria-describedby={error ? errorId : undefined}
          onClick={() => libraryInput.current?.click()}
        >
          <ImagePlus aria-hidden="true" />
          {t('patients.identifierPhoto.choose')}
        </Button>
        {busy ? (
          <span role="status" className="text-sm text-slate-600">
            {t('patients.identifierPhoto.processing')}
          </span>
        ) : null}
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          aria-label={t('patients.identifierPhoto.take')}
          data-testid={`identifier-photo-camera-${index}`}
          onChange={(e) => void onFile(e)}
        />
        <input
          ref={libraryInput}
          type="file"
          accept="image/*"
          hidden
          aria-label={t('patients.identifierPhoto.choose')}
          data-testid={`identifier-photo-library-${index}`}
          onChange={(e) => void onFile(e)}
        />
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-danger text-sm">
          {error}
        </p>
      ) : null}
      {image ? (
        <div className="flex items-end gap-2">
          <img
            src={image}
            alt={t('patients.identifierPhoto.alt', { index: index + 1 })}
            className="h-28 max-w-[14rem] rounded-md border border-slate-300 object-contain"
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => form.setValue(name, null, { shouldDirty: true })}
          >
            <Trash2 aria-hidden="true" />
            {t('patients.identifierPhoto.remove')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
