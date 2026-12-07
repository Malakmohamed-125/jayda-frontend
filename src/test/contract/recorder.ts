import { server } from '@/mocks/server';

export interface Exchange {
  method: string;
  pathname: string;
  status: number;
  requestBody: unknown;
  responseBody: unknown;
}

async function readJson(source: Request | Response): Promise<unknown> {
  const text = await source.clone().text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/** Records every mocked request/response pair handled by MSW. */
export function recordExchanges() {
  const exchanges: Promise<Exchange>[] = [];
  const requestBodies = new Map<string, Promise<unknown>>();
  const onStart = ({ request, requestId }: { request: Request; requestId: string }) => {
    const hasBody = request.method !== 'GET' && request.method !== 'DELETE';
    requestBodies.set(requestId, hasBody ? readJson(request) : Promise.resolve(undefined));
  };
  const onMocked = ({
    request,
    requestId,
    response,
  }: {
    request: Request;
    requestId: string;
    response: Response;
  }) => {
    const body = requestBodies.get(requestId) ?? Promise.resolve(undefined);
    const responseBody = response.status === 204 ? Promise.resolve(undefined) : readJson(response);
    exchanges.push(
      (async () => ({
        method: request.method,
        pathname: new URL(request.url).pathname,
        status: response.status,
        requestBody: await body,
        responseBody: await responseBody,
      }))(),
    );
  };
  server.events.on('request:start', onStart);
  server.events.on('response:mocked', onMocked);
  return {
    async all(): Promise<Exchange[]> {
      return Promise.all(exchanges);
    },
    stop() {
      server.events.removeListener('request:start', onStart);
      server.events.removeListener('response:mocked', onMocked);
    },
  };
}
