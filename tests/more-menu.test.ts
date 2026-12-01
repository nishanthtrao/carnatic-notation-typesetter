// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test, vi } from 'vitest';
import { Toolbar } from '../src/components/Toolbar';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The glass toolbar groups have backdrop-filter, which traps fixed-position
// children inside the capsule. The More menu must live outside the toolbar.
test('More menu opens outside the toolbar and runs the chosen command', () => {
  const host = document.createElement('div');
  document.body.append(host);
  const onCommand = vi.fn();
  const root = createRoot(host);
  act(() => root.render(createElement(Toolbar, { onCommand, desktop: false })));

  act(() => host.querySelector<HTMLButtonElement>('button.tb-more')!.click());
  const menu = document.querySelector<HTMLElement>('.menu[role="menu"]')!;
  expect(menu).not.toBeNull();
  expect(menu.closest('.toolbar')).toBeNull();
  expect(menu.parentElement).toBe(document.body);

  const item = [...menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find((b) => b.textContent?.includes('Examples'))!;
  act(() => item.click());
  expect(onCommand).toHaveBeenCalledWith('examples');
  expect(document.querySelector('.menu')).toBeNull();

  act(() => root.unmount());
  host.remove();
});
