import { expect, test } from 'vitest';
import { shortcutHints } from '../src/components/Toolbar';

const save = 'Save to a file on your device (⌘S; ⇧⌘S to save a copy elsewhere)';
test('Apple devices show ⌘, others Ctrl+', () => {
  expect(shortcutHints(save, false, true, false)).toBe(save);
  expect(shortcutHints(save, false, false, false)).toBe('Save to a file on your device (Ctrl+S; Ctrl+Shift+S to save a copy elsewhere)');
  expect(shortcutHints('Print (⌘P)', false, false, false)).toBe('Print (Ctrl+P)');
});
test('the website does not promise ⌘N (browsers keep it); the desktop app does', () => {
  expect(shortcutHints('New song (⌘N)', false, true, false)).toBe('New song');
  expect(shortcutHints('New song (⌘N)', true, true, false)).toBe('New song (⌘N)');
});
test('no shortcut hints on phones and tablets without a keyboard', () => {
  expect(shortcutHints(save, false, true, true)).toBe('Save to a file on your device');
  expect(shortcutHints('Print (⌘P)', false, true, true)).toBe('Print');
  expect(shortcutHints('Open an example', false, true, true)).toBe('Open an example');
});
