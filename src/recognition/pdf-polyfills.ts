/*
 * What PDF.js needs that browsers from before 2024 lack (Chrome 118, Safari 17.3,
 * Firefox 120 and older; Chrome 109 is the last on Windows 7 and 8). Its legacy
 * build brings most of its own polyfills, but not this one.
 * SPDX-License-Identifier: GPL-2.0-only
 */
const P = Promise as unknown as { withResolvers?: unknown };
if (typeof P.withResolvers !== 'function') {
  Object.defineProperty(Promise, 'withResolvers', {
    configurable: true,
    writable: true,
    value: function withResolvers<T>() {
      let resolve!: (v: T | PromiseLike<T>) => void;
      let reject!: (e?: unknown) => void;
      const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    },
  });
}
export {};
