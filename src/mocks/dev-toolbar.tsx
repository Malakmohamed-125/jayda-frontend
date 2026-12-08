import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { mockControls } from './controls';
import type { FailureKind } from './scenarios/scenarios';

const FAILURES: FailureKind[] = [
  'server',
  'unavailable',
  'timeout',
  'network_before_commit',
  'network_after_commit',
  'forbidden',
  'unauthenticated',
];

/** Developer-only scenario switcher (English only: not part of the clinical UI). */
function MockToolbar() {
  const [open, setOpen] = useState(false);
  const [latency, setLatency] = useState(250);
  const [failure, setFailure] = useState<FailureKind>('server');
  const [message, setMessage] = useState('');
  return (
    <div
      dir="ltr"
      lang="en"
      className="fixed bottom-20 left-3 z-[100] rounded-lg border border-amber-500 bg-amber-50 text-xs text-amber-950 shadow-lg"
    >
      <button
        type="button"
        className="min-h-10 px-3 font-bold"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        MOCK API ⚙
      </button>
      {open ? (
        <div className="space-y-2 border-t border-amber-300 p-3">
          <label className="block">
            Latency (ms)
            <input
              type="number"
              min={0}
              step={50}
              value={latency}
              className="ms-2 w-20 rounded border px-1"
              onChange={(e) => {
                const ms = Number(e.target.value);
                setLatency(ms);
                mockControls.setLatency(ms);
              }}
            />
          </label>
          <label className="block">
            Fail next write/read
            <select
              className="ms-2 rounded border px-1"
              value={failure}
              onChange={(e) => setFailure(e.target.value as FailureKind)}
            >
              {FAILURES.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="rounded border border-amber-600 px-2 py-1"
            onClick={() => {
              mockControls.failNext({ kind: failure });
              setMessage(`Next API request will fail: ${failure}`);
            }}
          >
            Arm failure
          </button>
          <button
            type="button"
            className="ms-2 rounded border border-amber-600 px-2 py-1"
            onClick={() => {
              mockControls.reset();
              window.location.reload();
            }}
          >
            Reset mock data
          </button>
          {message ? <p role="status">{message}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

export function mountMockToolbar(): void {
  const host = document.createElement('div');
  host.id = 'jayda-mock-toolbar';
  document.body.appendChild(host);
  createRoot(host).render(<MockToolbar />);
}
