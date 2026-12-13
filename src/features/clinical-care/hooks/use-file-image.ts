import { useEffect, useState } from 'react';
import { getClinicalFileContent } from '../api/clinical.api';

export type FileImage =
  | { status: 'none' }
  | { status: 'loading' }
  | { status: 'ready'; url: string }
  | { status: 'unavailable' };

/**
 * Loads an image file's bytes into an object URL for display or print. `unavailable` means the
 * content could not be read (in the mock, the bytes are lost on page reload).
 */
export function useFileImage(fileId: string | null | undefined): FileImage {
  const [loaded, setLoaded] = useState<{ id: string; image: FileImage } | null>(null);
  useEffect(() => {
    if (!fileId) return;
    let cancelled = false;
    let created: string | null = null;
    getClinicalFileContent(fileId).then(
      (blob) => {
        if (cancelled) return;
        created = URL.createObjectURL(blob);
        setLoaded({ id: fileId, image: { status: 'ready', url: created } });
      },
      () => {
        if (!cancelled) setLoaded({ id: fileId, image: { status: 'unavailable' } });
      },
    );
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [fileId]);
  if (!fileId) return { status: 'none' };
  return loaded?.id === fileId ? loaded.image : { status: 'loading' };
}
