/**
 * Wraps an action that must not happen twice. Calls made while it is running, or after it has
 * succeeded, do nothing and resolve to false. After a failure it can be tried again.
 */
export function sendOnce<A extends unknown[]>(send: (...args: A) => Promise<void>): (...args: A) => Promise<boolean> {
  let spent = false;
  return async (...args) => {
    if (spent) return false;
    spent = true;
    try {
      await send(...args);
      return true;
    } catch (error) {
      spent = false;
      throw error;
    }
  };
}
