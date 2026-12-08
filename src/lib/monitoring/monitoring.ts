/**
 * Privacy-safe frontend monitoring interface (ARCH 22, CHK 17).
 * Events NEVER carry patient data, request/response bodies, URLs with identifiers or screenshots.
 * Phase 1 ships an in-memory sink; a real (on-premise) collector is deferred and plugs in via setSink().
 */
export type MonitoringEvent =
  | { type: 'api_failure'; method: string; status: number; requestId?: string | undefined }
  | { type: 'render_error'; boundary: string; errorName: string }
  | { type: 'unhandled_error'; errorName: string }
  | { type: 'web_vital'; name: string; value: number };

export interface MonitoringSink {
  send(event: MonitoringEvent & { at: string; appVersion: string; route: string }): void;
}

const MAX_BUFFER = 200;

export class InMemorySink implements MonitoringSink {
  readonly events: Parameters<MonitoringSink['send']>[0][] = [];
  send(event: Parameters<MonitoringSink['send']>[0]): void {
    this.events.push(event);
    if (this.events.length > MAX_BUFFER) this.events.shift();
  }
}

/** Replace concrete ids in a path with placeholders so routes carry no identifiers. */
export function templateRoute(pathname: string): string {
  return pathname
    .split('/')
    .map((segment) => (/\d/.test(segment) && segment.length > 3 ? ':id' : segment))
    .join('/');
}

let sink: MonitoringSink = new InMemorySink();
let appVersion = 'dev';

function currentRoute(): string {
  return typeof location === 'undefined' ? '' : templateRoute(location.pathname);
}

function emit(event: MonitoringEvent): void {
  try {
    sink.send({ ...event, at: new Date().toISOString(), appVersion, route: currentRoute() });
  } catch {
    // monitoring must never break the app
  }
}

export const monitoring = {
  setSink(next: MonitoringSink): void {
    sink = next;
  },
  getSink(): MonitoringSink {
    return sink;
  },
  setAppVersion(version: string): void {
    appVersion = version;
  },
  captureApiFailure(event: { method: string; status: number; requestId?: string | undefined }) {
    emit({ type: 'api_failure', ...event });
  },
  captureRenderError(boundary: string, error: unknown) {
    emit({
      type: 'render_error',
      boundary,
      errorName: error instanceof Error ? error.name : 'Unknown',
    });
  },
  captureUnhandled(error: unknown) {
    emit({ type: 'unhandled_error', errorName: error instanceof Error ? error.name : 'Unknown' });
  },
  captureWebVital(name: string, value: number) {
    emit({ type: 'web_vital', name, value });
  },
};
