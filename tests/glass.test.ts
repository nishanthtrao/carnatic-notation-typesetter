// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { startGlass } from '../src/lib/glass';

const setup = (ua: string, prefs: Record<string, boolean> = {}) => {
  vi.stubGlobal('navigator', { ...navigator, userAgent: ua });
  vi.stubGlobal('CSS', { supports: () => true });
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: !!prefs[q], addEventListener: () => {} }));
  const root = document.createElement('html');
  startGlass(root);
  return root.classList.contains('glass');
};
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
afterEach(() => vi.unstubAllGlobals());

test('on for Apple devices that can blur', () => {
  expect(setup(MAC)).toBe(true);
  expect(setup('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15')).toBe(true);
});

test('off on other systems', () => {
  expect(setup('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0')).toBe(false);
  expect(setup('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile')).toBe(false);
});

test('off when Reduce Transparency or Increase Contrast is on', () => {
  expect(setup(MAC, { '(prefers-reduced-transparency: reduce)': true })).toBe(false);
  expect(setup(MAC, { '(prefers-contrast: more)': true })).toBe(false);
});
