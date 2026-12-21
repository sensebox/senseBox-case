import { useEffect, useRef, useState } from "react";

const DEBOUNCE_MS = 200;
// A job that has already run this long is abandoned for a newer design instead
// of finishing first; shorter jobs complete so the WASM module stays warm.
const RESTART_AFTER_MS = 750;
const FAILURE = "Could not generate the printed case. Reload and try again.";

/**
 * Builds printed solids for `design` in a long-lived Manifold worker.
 * Only the latest design is queued, and results are returned only while they
 * still match the current design, so stale geometry is never shown or exported.
 */
export function usePrintedGeometry(design, enabled) {
  const [state, setState] = useState(null);
  const jobs = useRef({ worker: null, running: null, startedAt: 0, pending: null });

  useEffect(() => () => jobs.current.worker?.terminate(), []);

  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(() => submit(design), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [design, enabled]);

  function worker() {
    const j = jobs.current;
    if (j.worker) return j.worker;
    j.worker = new Worker(new URL("./printedCase.worker.js", import.meta.url), { type: "module" });
    j.worker.onmessage = ({ data }) => finish({ design: j.running, ...data });
    j.worker.onerror = (event) => {
      event.preventDefault?.();
      reset();
      finish({ design: j.running, error: FAILURE });
    };
    return j.worker;
  }

  function reset() {
    jobs.current.worker?.terminate();
    jobs.current.worker = null;
  }

  function start(next) {
    const j = jobs.current;
    j.running = next;
    j.startedAt = performance.now();
    worker().postMessage(next);
  }

  function finish(result) {
    const j = jobs.current;
    j.running = null;
    setState(result);
    if (j.pending) {
      const next = j.pending;
      j.pending = null;
      start(next);
    }
  }

  function submit(next) {
    const j = jobs.current;
    if (!j.running) return start(next);
    if (performance.now() - j.startedAt > RESTART_AFTER_MS) {
      reset();
      j.pending = null;
      return start(next);
    }
    j.pending = next;
  }

  const current = enabled && state?.design === design ? state : null;
  return {
    printed: current?.result ?? null,
    error: current?.error ?? null,
    busy: enabled && !current,
  };
}
