import { expect, test } from 'vitest';
import { safeFileName } from '../src/lib/files';

test('file names from song titles are safe everywhere', () => {
  expect(safeFileName('Inta Chauka - Pantuvarali - varna')).toBe('Inta Chauka - Pantuvarali - varna');
  expect(safeFileName('a/b:c*?"<>|')).toBe('abc');
  expect(safeFileName('')).toBe('notation');
  expect(safeFileName(undefined, 'Untitled')).toBe('Untitled');
  expect(safeFileName('..')).toBe('notation');
  expect(safeFileName('   ')).toBe('notation');
  expect(safeFileName('  Varnam. ')).toBe('Varnam');
  expect(safeFileName('CON')).toBe('CON (notation)');
  expect(safeFileName('com1')).toBe('com1 (notation)');
  expect(safeFileName('Concert')).toBe('Concert');
  // Windows also keeps these before a dot
  expect(safeFileName('CON.txt')).toBe('CON (notation).txt');
  expect(safeFileName('Aux.notation')).toBe('Aux (notation).notation');
  expect(safeFileName('lpt9 .x')).toBe('lpt9 (notation) .x');
  expect(safeFileName('Con. Sankarabharanam')).toBe('Con (notation). Sankarabharanam');
  expect(safeFileName('Console.song')).toBe('Console.song');
  // half of a character pair on its own is dropped; a whole pair stays
  expect(safeFileName('a\uD800b\uDC00c')).toBe('abc');
  expect(safeFileName('\uD83C\uDFBB')).toBe('🎻');
  expect(safeFileName('‮abc')).toBe('abc');
  expect(safeFileName('🎻 Varnam')).toBe('🎻 Varnam');
  expect(Array.from(safeFileName('x'.repeat(300))).length).toBe(100);
  // Kannada takes 3 bytes a letter: still under the 255-byte limit of file systems, with room for .txt
  const kn = safeFileName('ಸ'.repeat(300));
  expect(new TextEncoder().encode(kn + '.txt').length).toBeLessThanOrEqual(255);
  expect(Array.from(kn).length).toBe(66);
});
