/**
 * MOCK file storage adapter (13 Dec). Uploaded result files and newborn footprints are kept in
 * this browser tab's memory ONLY: they are lost when the page reloads, and nothing is stored
 * permanently. The metadata (db.clinical.files) is persisted with the rest of the mock data, so
 * after a reload the record still names the file but its content answers 410. The backend must
 * store the bytes permanently (see POST /v1/clinical/files in the provisional contract).
 */
const contents = new Map<string, { bytes: Uint8Array; mediaType: string }>();

export const mockFileStore = {
  put(id: string, bytes: Uint8Array, mediaType: string): void {
    contents.set(id, { bytes, mediaType });
  },
  get(id: string): { bytes: Uint8Array; mediaType: string } | undefined {
    return contents.get(id);
  },
  clear(): void {
    contents.clear();
  },
};

/** Checks the first bytes, so a renamed file cannot pass as another type. */
export function sniffMediaType(bytes: Uint8Array): string | null {
  const b = (i: number) => bytes[i] ?? -1;
  if (b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46) return 'application/pdf';
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return 'image/png';
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return 'image/jpeg';
  return null;
}
