import { useWatch, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { PhotoCapture } from '@/components/forms/photo-capture';
import type { PatientFormInput, PatientFormValues } from '../schemas/patient.schema';

type PatientForm = UseFormReturn<PatientFormInput, unknown, PatientFormValues>;

/** Photo of an identifier's document (CL-05, provisional), saved with the patient. */
export function IdentifierDocumentPhoto({ form, index }: { form: PatientForm; index: number }) {
  const { t } = useTranslation();
  const name = `identifiers.${index}.documentImage` as const;
  const image = useWatch({ control: form.control, name });
  return (
    <div className="col-span-full">
      <PhotoCapture
        value={image}
        onChange={(dataUrl) => form.setValue(name, dataUrl, { shouldDirty: true })}
        alt={t('patients.identifierPhoto.alt', { index: index + 1 })}
        testId={`identifier-photo-${String(index)}`}
      />
    </div>
  );
}
