import { HttpResponse } from 'msw';
import type { Schemas } from '@/lib/api/schema';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { db } from '../db';
import { sha256Hex } from '../document-service';
import { mockFileStore, sniffMediaType } from '../file-store';
import { clinicalReference } from '../fixtures/clinical-reference';
import { actor, authorizeAny, nextIdOf, now } from './clinical-helpers';
import { authorize, json, problem, route, withIdempotency } from './http-helpers';

type S = Schemas;
const P = PERMISSIONS;

/**
 * Result files and newborn footprints (13 Dec). SIMULATED storage: the bytes stay in this
 * browser tab's memory (mocks/file-store.ts) and are lost on reload. Not permanent storage.
 */
export const clinicalFileHandlers = [
  route('post', '/v1/clinical/files', async ({ request }) => {
    const form = await request.clone().formData();
    const purpose = form.get('purpose');
    const auth =
      purpose === 'newborn_footprint' ? authorize(P.obstetricsWrite) : authorize(P.resultWrite);
    if (auth instanceof Response) return auth;
    return withIdempotency(request, 'clinical_file', async () => {
      const file = form.get('file');
      const patientId = form.get('patientId');
      const orderId = form.get('orderId');
      if (purpose !== 'result' && purpose !== 'newborn_footprint')
        return problem(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'purpose', code: 'invalid' }],
        });
      // Duck-typed: in tests the File class of the page and of the HTTP layer can differ.
      if (!isFileLike(file) || file.size === 0)
        return problem(400, 'VALIDATION_FAILED', { errors: [{ field: 'file', code: 'required' }] });
      if (typeof patientId !== 'string' || !db.patients.some((p) => p.id === patientId))
        return problem(404, 'NOT_FOUND');
      let order: S['ClinicalOrder'] | undefined;
      if (purpose === 'result') {
        order = db.clinical.orders.find((o) => o.id === orderId);
        if (!order || order.patientId !== patientId) return problem(404, 'NOT_FOUND');
      }
      const rule = clinicalReference.fileRules[purpose];
      const bytes = new Uint8Array(await file.arrayBuffer());
      const sniffed = sniffMediaType(bytes);
      if (!sniffed || !rule.mediaTypes.includes(sniffed))
        return problem(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'file', code: 'type_not_allowed' }],
        });
      if (bytes.byteLength > rule.maxBytes)
        return problem(400, 'VALIDATION_FAILED', {
          errors: [{ field: 'file', code: 'too_large' }],
        });
      const who = actor(auth);
      const record: S['ClinicalFile'] = {
        id: nextIdOf('file'),
        patientId,
        purpose,
        orderId: order?.id ?? null,
        newbornId: null,
        fileName: (file.name || 'file').slice(0, 200),
        mediaType: sniffed,
        sizeBytes: bytes.byteLength,
        sha256: await sha256Hex(bytes),
        uploadedAt: now(),
        uploadedByNameAr: who.nameAr,
        uploadedByNameEn: who.nameEn,
        storage: 'mock_browser_memory',
      };
      mockFileStore.put(record.id, bytes, sniffed);
      db.clinical.files.push(record);
      return json(record, 201);
    });
  }),

  route<{ fileId: string }>('get', '/v1/clinical/files/:fileId/content', ({ params }) => {
    const auth = authorizeAny(P.clinicalRead);
    if (auth instanceof Response) return auth;
    const record = db.clinical.files.find((f) => f.id === params.fileId);
    if (!record) return problem(404, 'NOT_FOUND');
    const content = mockFileStore.get(record.id);
    if (!content) return problem(410, 'FILE_CONTENT_UNAVAILABLE');
    return new HttpResponse(content.bytes.slice().buffer, {
      status: 200,
      headers: {
        'Content-Type': content.mediaType,
        'Content-Disposition': `inline; filename="${encodeURIComponent(record.fileName)}"`,
      },
    });
  }),
];

function isFileLike(value: unknown): value is File {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as File).arrayBuffer === 'function' &&
    typeof (value as File).size === 'number'
  );
}
