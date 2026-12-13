import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { useId, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { prepareDocumentImage } from '@/lib/images/prepare-document-image';

/**
 * "Take photo" (rear camera on a phone or tablet) and "Choose from photos" (photo library or
 * file picker). The picture is downscaled on the device and handed back as a data URL.
 * Used for identifier documents (CL-05) and booking attachments.
 */
export function PhotoCapture({
  value,
  onChange,
  alt,
  testId,
}: {
  value: string | null | undefined;
  onChange: (dataUrl: string | null) => void;
  /** Accessible description of the picture once chosen. */
  alt: string;
  /** Prefix for data-testid on the wrapper and the two file inputs. */
  testId: string;
}) {
  const { t } = useTranslation();
  const cameraInput = useRef<HTMLInputElement>(null);
  const libraryInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    const result = await prepareDocumentImage(file);
    setBusy(false);
    if (result.ok) onChange(result.dataUrl);
    else setError(t(`common.photo.errors.${result.error}`));
  };

  return (
    <div className="space-y-2" data-testid={testId}>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          aria-describedby={error ? errorId : undefined}
          onClick={() => cameraInput.current?.click()}
        >
          <Camera aria-hidden="true" />
          {t('common.photo.take')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          aria-describedby={error ? errorId : undefined}
          onClick={() => libraryInput.current?.click()}
        >
          <ImagePlus aria-hidden="true" />
          {t('common.photo.choose')}
        </Button>
        {busy ? (
          <span role="status" className="text-sm text-slate-600">
            {t('common.photo.processing')}
          </span>
        ) : null}
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          aria-label={t('common.photo.take')}
          data-testid={`${testId}-camera`}
          onChange={(e) => void onFile(e)}
        />
        <input
          ref={libraryInput}
          type="file"
          accept="image/*"
          hidden
          aria-label={t('common.photo.choose')}
          data-testid={`${testId}-library`}
          onChange={(e) => void onFile(e)}
        />
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-danger text-sm">
          {error}
        </p>
      ) : null}
      {value ? (
        <div className="flex items-end gap-2">
          <img
            src={value}
            alt={alt}
            className="h-28 max-w-[14rem] rounded-md border border-slate-300 object-contain"
          />
          <Button variant="ghost" size="sm" onClick={() => onChange(null)}>
            <Trash2 aria-hidden="true" />
            {t('common.photo.remove')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
