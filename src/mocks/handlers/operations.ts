import { db } from '../db';
import { authorize, json, problem, route } from './http-helpers';

export const operationHandlers = [
  route<{ idempotencyKey: string }>('get', '/v1/operations/:idempotencyKey', ({ params }) => {
    const auth = authorize();
    if (auth instanceof Response) return auth;
    const operation = db.operations[params.idempotencyKey];
    if (!operation) return problem(404, 'NOT_FOUND');
    return json({
      idempotencyKey: operation.key,
      status: operation.status,
      httpStatus: operation.httpStatus,
      resourceType: operation.resourceType,
      resourceId: operation.resourceId,
    });
  }),
];
