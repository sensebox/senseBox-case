import { useCallback, useReducer, useRef } from "react";

/** Most steps kept; older ones are dropped. */
export const HISTORY_LIMIT = 100;
/** Changes closer together than this (a drag, typing a number) undo as one step. */
export const MERGE_MS = 600;

export const emptyHistory = () => ({ past: [], future: [], at: -Infinity });

/** History after `previous` was replaced by a new value at time `now`. */
export function record(history, previous, now) {
  if (history.past.length && now - history.at < MERGE_MS)
    return { past: history.past, future: [], at: now };
  return { past: [...history.past, previous].slice(-HISTORY_LIMIT), future: [], at: now };
}

/** Step back from `current`; null when there is nothing to undo. */
export function undoStep(history, current) {
  if (!history.past.length) return null;
  return {
    value: history.past.at(-1),
    history: {
      past: history.past.slice(0, -1),
      future: [current, ...history.future],
      at: -Infinity,
    },
  };
}

/** Step forward again from `current`; null when there is nothing to redo. */
export function redoStep(history, current) {
  if (!history.future.length) return null;
  return {
    value: history.future[0],
    history: { past: [...history.past, current], future: history.future.slice(1), at: -Infinity },
  };
}

/**
 * State with undo and redo. `set` accepts a value or an updater like useState's
 * setter; `reset` replaces the value and forgets its history.
 */
export function useUndoable(initial) {
  const ref = useRef(null);
  if (!ref.current) ref.current = { value: initial, history: emptyHistory() };
  const [, render] = useReducer((n) => n + 1, 0);
  const set = useCallback((update) => {
    const { value, history } = ref.current;
    const next = typeof update === "function" ? update(value) : update;
    if (Object.is(next, value)) return;
    ref.current = { value: next, history: record(history, value, Date.now()) };
    render();
  }, []);
  const step = useCallback((move) => {
    const result = move(ref.current.history, ref.current.value);
    if (!result) return false;
    ref.current = result;
    render();
    return true;
  }, []);
  const undo = useCallback(() => step(undoStep), [step]);
  const redo = useCallback(() => step(redoStep), [step]);
  const reset = useCallback((value) => {
    ref.current = { value, history: emptyHistory() };
    render();
  }, []);
  const { value, history } = ref.current;
  return {
    value,
    set,
    undo,
    redo,
    reset,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  };
}
