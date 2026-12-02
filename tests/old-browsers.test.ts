import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { expect, test } from 'vitest';

// Safari before 16.4 (iOS 16.3 and older) rejects a whole script file that has a regex
// lookbehind in it, so the app would not start at all: keep them out of our code.
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|cjs|js)$/.test(n) ? [p] : [];
  });

test('no regex lookbehind in the app or the desktop app', () => {
  const found = [...files('src'), ...files('desktop')].filter((f) => /\(\?<[=!]/.test(readFileSync(f, 'utf8')));
  expect(found).toEqual([]);
});
