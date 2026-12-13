import { Download, Eye, FileUp, Loader2, Trash2 } from 'lucide-react';
import { useId, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api/api-error';
import { newIdempotencyKey } from '@/lib/api/idempotency';
import type { Schemas } from '@/lib/api/schema';
import { getClinicalFileContent, uploadClinicalFile } from '../api/clinical.api';
import { useClinicalReference } from '../hooks/use-clinical-queries';

type ClinicalFile = Schemas['ClinicalFile'];
type Purpose = Schemas['ClinicalFilePurpose'];

const sizeText = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const extensionOf = (mediaType: string) =>
  mediaType === 'application/pdf' ? 'PDF' : mediaType.replace('image/', '').toUpperCase();

/** Saves a blob as a file through a temporary link. */
function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Note shown with every mock-stored file: the bytes are not kept permanently. */
function StorageNote({ file }: { file: ClinicalFile }) {
  const { t } = useTranslation();
  if (file.storage !== 'mock_browser_memory') return null;
  return (
    <p className="text-xs text-amber-800" data-testid="file-storage-note">
      {t('clinical.files.mockStorage')}
    </p>
  );
}

/**
 * Picks and uploads one clinical file (13 Dec, requirements 7 and 11). Type and size rules come
 * from the clinical reference data, so the hospital can change them without a code change.
 * The upload starts as soon as a file is chosen; the parent receives the stored file record.
 */
export function ClinicalFileField({
  purpose,
  patientId,
  orderId,
  value,
  onChange,
  onBusyChange,
  testId,
  capture,
}: {
  purpose: Purpose;
  patientId: string;
  orderId?: string;
  value: ClinicalFile | null;
  onChange: (file: ClinicalFile | null) => void;
  onBusyChange?: (busy: boolean) => void;
  testId: string;
  /** Opens the rear camera on a tablet (footprints). */
  capture?: boolean;
}) {
  const { t } = useTranslation();
  const reference = useClinicalReference();
  const rule = reference.data?.fileRules[purpose];
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<'idle' | 'uploading' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  const setBusy = (busy: boolean) => {
    setState(busy ? 'uploading' : 'idle');
    onBusyChange?.(busy);
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !rule) return;
    if (!rule.mediaTypes.includes(file.type)) {
      setState('error');
      setError(
        t('clinical.files.typeNotAllowed', { types: rule.mediaTypes.map(extensionOf).join(', ') }),
      );
      return;
    }
    if (file.size > rule.maxBytes) {
      setState('error');
      setError(t('clinical.files.tooLarge', { max: sizeText(rule.maxBytes) }));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const stored = await uploadClinicalFile(
        { file, purpose, patientId, ...(orderId ? { orderId } : {}) },
        newIdempotencyKey(),
      );
      setBusy(false);
      onChange(stored);
    } catch (e) {
      onBusyChange?.(false);
      setState('error');
      const code =
        e instanceof ApiError ? e.fieldErrors.find((f) => f.field === 'file')?.code : undefined;
      setError(
        code === 'type_not_allowed'
          ? t('clinical.files.typeNotAllowed', {
              types: rule.mediaTypes.map(extensionOf).join(', '),
            })
          : code === 'too_large'
            ? t('clinical.files.tooLarge', { max: sizeText(rule.maxBytes) })
            : t('clinical.files.uploadFailed'),
      );
    }
  };

  return (
    <div className="space-y-1" data-testid={testId}>
      <input
        ref={input}
        type="file"
        className="sr-only"
        tabIndex={-1}
        accept={rule?.mediaTypes.join(',')}
        {...(capture ? { capture: 'environment' as const } : {})}
        data-testid={`${testId}-input`}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => void onFile(e)}
      />
      {value ? (
        <div
          className="flex flex-wrap items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-sm"
          data-testid={`${testId}-uploaded`}
        >
          <span className="font-medium" dir="ltr">
            {value.fileName}
          </span>
          <span className="text-xs text-slate-500" dir="ltr">
            {extensionOf(value.mediaType)} · {sizeText(value.sizeBytes)}
          </span>
          <span className="text-xs text-emerald-800">{t('clinical.files.uploaded')}</span>
          <FileActions file={value} />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange(null)}
            data-testid={`${testId}-remove`}
          >
            <Trash2 aria-hidden="true" className="size-4" />
            {t('clinical.files.remove')}
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={!rule || state === 'uploading'}
          onClick={() => input.current?.click()}
          data-testid={`${testId}-choose`}
        >
          {state === 'uploading' ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <FileUp aria-hidden="true" className="size-4" />
          )}
          {state === 'uploading' ? t('clinical.files.uploading') : t('clinical.files.choose')}
        </Button>
      )}
      {rule ? (
        <p className="text-xs text-slate-500">
          {t('clinical.files.rule', {
            types: rule.mediaTypes.map(extensionOf).join(', '),
            max: sizeText(rule.maxBytes),
          })}
        </p>
      ) : null}
      {value ? <StorageNote file={value} /> : null}
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-danger text-xs"
          data-testid={`${testId}-error`}
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Preview (opens in a new tab) and download for a stored clinical file. */
export function FileActions({ file }: { file: ClinicalFile }) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const load = async (mode: 'preview' | 'download') => {
    setError(null);
    try {
      const blob = await getClinicalFileContent(file.id);
      if (mode === 'download') {
        saveBlob(blob, file.fileName);
        return;
      }
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setError(
        e instanceof ApiError && e.code === 'FILE_CONTENT_UNAVAILABLE'
          ? t('clinical.files.unavailable')
          : t('clinical.files.loadFailed'),
      );
    }
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => void load('preview')}
        data-testid="file-preview"
      >
        <Eye aria-hidden="true" className="size-4" />
        {t('clinical.files.preview')}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => void load('download')}
        data-testid="file-download"
      >
        <Download aria-hidden="true" className="size-4" />
        {t('clinical.files.download')}
      </Button>
      {error ? (
        <span role="alert" className="text-danger text-xs" data-testid="file-error">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/** One stored file shown on a record: name, type, size, who uploaded it, and preview/download. */
export function ClinicalFileLine({ file }: { file: ClinicalFile }) {
  const { t, i18n } = useTranslation();
  return (
    <div className="space-y-0.5 text-xs text-slate-600" data-testid="clinical-file">
      <p>
        {t('clinical.files.attached')}{' '}
        <span className="font-medium" dir="ltr">
          {file.fileName}
        </span>{' '}
        <span dir="ltr">
          ({extensionOf(file.mediaType)} · {sizeText(file.sizeBytes)})
        </span>{' '}
        · {i18n.language === 'en' ? file.uploadedByNameEn : file.uploadedByNameAr}
        <FileActions file={file} />
      </p>
      <StorageNote file={file} />
    </div>
  );
}
