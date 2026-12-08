import { describe, expect, it } from 'vitest';
import { InMemorySink, monitoring, templateRoute } from './monitoring';

describe('privacy-safe monitoring', () => {
  it('templates identifiers out of routes', () => {
    expect(templateRoute('/patients/pat-0001/edit')).toBe('/patients/:id/edit');
    expect(templateRoute('/outpatient/appointments')).toBe('/outpatient/appointments');
  });

  it('records only whitelisted, non-identifying fields', () => {
    const sink = new InMemorySink();
    monitoring.setSink(sink);
    monitoring.setAppVersion('1.2.3');
    monitoring.captureApiFailure({ method: 'POST', status: 409, requestId: 'r1' });
    monitoring.captureRenderError('route', new TypeError('patient Mariam 29504120102248 failed'));
    expect(sink.events).toHaveLength(2);
    expect(sink.events[0]).toMatchObject({
      type: 'api_failure',
      method: 'POST',
      status: 409,
      appVersion: '1.2.3',
    });
    expect(JSON.stringify(sink.events)).not.toContain('29504120102248');
    expect(sink.events[1]).toMatchObject({ type: 'render_error', errorName: 'TypeError' });
  });

  it('bounds the in-memory buffer', () => {
    const sink = new InMemorySink();
    for (let i = 0; i < 250; i += 1)
      sink.send({ type: 'unhandled_error', errorName: 'E', at: '', appVersion: '', route: '' });
    expect(sink.events).toHaveLength(200);
  });

  it('never throws when the sink fails', () => {
    monitoring.setSink({
      send() {
        throw new Error('sink down');
      },
    });
    expect(() => monitoring.captureUnhandled(new Error('x'))).not.toThrow();
    monitoring.setSink(new InMemorySink());
  });
});
