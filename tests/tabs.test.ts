// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { addSnapshot, clearHistory, loadHistory } from '../src/lib/history';
import { TAB_ID, isTabOpen } from '../src/lib/tab';

afterEach(() => {
  clearHistory();
  vi.unstubAllGlobals();
});

describe('two open tabs keep separate versions', () => {
  const t0 = Date.UTC(2026, 11, 1, 9);
  test('work in one tab within a few minutes is one version', () => {
    addSnapshot('Title: "A"\nS: s', { tab: 'a', now: t0 });
    addSnapshot('Title: "A"\nS: s r', { tab: 'a', now: t0 + 30_000 });
    expect(loadHistory().map((s) => s.title)).toEqual(['A']);
  });
  test("another tab's work is never folded into it", () => {
    addSnapshot('Title: "ALPHA"\nS: s', { tab: 'a', now: t0 });
    addSnapshot('Title: "BRAVO"\nS: p', { tab: 'b', now: t0 + 10_000 });
    addSnapshot('Title: "ALPHA"\nS: s r', { tab: 'a', now: t0 + 20_000 });
    addSnapshot('Title: "BRAVO"\nS: p d', { tab: 'b', now: t0 + 30_000 });
    // one version per tab, each with that tab's latest text, newest first
    expect(loadHistory().map((s) => s.text)).toEqual(['Title: "BRAVO"\nS: p d', 'Title: "ALPHA"\nS: s r']);
  });
});

describe('isTabOpen', () => {
  test('asks Web Locks whether that tab still holds its lock', async () => {
    vi.stubGlobal('navigator', { locks: { query: async () => ({ held: [{ name: 'cmnt-tab-other' }] }) } });
    expect(await isTabOpen('other')).toBe(true);
    expect(await isTabOpen('gone')).toBe(false);
    expect(await isTabOpen(TAB_ID)).toBe(false); // this tab is not "another" tab
    expect(await isTabOpen(undefined)).toBe(false);
  });
  test('without Web Locks it cannot tell, so it says no', async () => {
    vi.stubGlobal('navigator', {});
    expect(await isTabOpen('other')).toBe(false);
  });
});

describe('making room when storage is full', () => {
  test('shrinkHistory drops the older half, then the last one, then reports nothing left', async () => {
    const { shrinkHistory } = await import('../src/lib/history');
    for (let i = 0; i < 6; i++) addSnapshot('Title: "v' + i + '"\nS: s', { reason: 'Saved', now: Date.UTC(2026, 0, 1, i) });
    expect(shrinkHistory()).toBe(true);
    expect(loadHistory().map((s) => s.title)).toEqual(['v5', 'v4', 'v3']);
    while (loadHistory().length) expect(shrinkHistory()).toBe(true);
    expect(shrinkHistory()).toBe(false);
  });
});

describe('the computer clock going back', () => {
  test('work after the clock was set back starts new versions instead of all merging into one', () => {
    const t0 = Date.UTC(2026, 11, 2, 12);
    addSnapshot('Title: "v1"\nS: s', { tab: 'a', now: t0 });
    for (let h = 0; h < 6; h++) addSnapshot('Title: "v' + (h + 2) + '"\nS: s r', { tab: 'a', now: t0 - 86_400_000 + h * 3_600_000 });
    expect(loadHistory().length).toBeGreaterThan(5);
  });
});
