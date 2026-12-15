// The main thread's idle time, within `timeout` ms: low-priority reads that should not take a frame from a scroll. Where
// there is no idle callback (the tests' DOM), the next frame.
export const idle = (fn: () => void, timeout = 1000): number =>
  typeof requestIdleCallback === 'function'
    ? requestIdleCallback(fn, { timeout })
    : requestAnimationFrame(fn);
export const cancelIdle = (id: number): void =>
  typeof cancelIdleCallback === 'function' ? cancelIdleCallback(id) : cancelAnimationFrame(id);

/** `fn` in idle time, at most once per `gapMs`; asking again while one waits does nothing. */
export function paced(fn: () => void, gapMs: number): { schedule(): void; cancel(): void } {
  let id = 0;
  let wait = 0;
  let last = Number.NEGATIVE_INFINITY;
  const run = (): void => {
    id = 0;
    last = performance.now();
    fn();
  };
  const schedule = (): void => {
    if (id || wait) return;
    const left = last + gapMs - performance.now();
    if (left <= 0) id = idle(run);
    else wait = window.setTimeout(() => ((wait = 0), schedule()), left);
  };
  return {
    schedule,
    cancel() {
      cancelIdle(id);
      clearTimeout(wait);
      id = wait = 0;
    },
  };
}
