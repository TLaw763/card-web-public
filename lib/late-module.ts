export interface LateModule<T> {
  /** The module once it has loaded, so it can be shown without waiting. */
  readonly loaded: T | undefined;
  /** Loads it once. After a failure the next call tries again. */
  load: () => Promise<T>;
}

/** A part of a page that isn't in its first load. */
export function lateModule<T>(importModule: () => Promise<T>): LateModule<T> {
  let loaded: T | undefined;
  let pending: Promise<T> | undefined;
  return {
    get loaded() {
      return loaded;
    },
    load() {
      pending ??= importModule().then(
        (module) => (loaded = module),
        (error: unknown) => {
          pending = undefined;
          throw error;
        },
      );
      return pending;
    },
  };
}

/** Runs once the browser has nothing more urgent to do. Returns a cancel. */
export function whenIdle(run: () => void): () => void {
  // Safari has no requestIdleCallback.
  if (!("requestIdleCallback" in window)) {
    const timer = setTimeout(run, 1_000);
    return () => clearTimeout(timer);
  }
  const handle = window.requestIdleCallback(run, { timeout: 3_000 });
  return () => window.cancelIdleCallback(handle);
}
