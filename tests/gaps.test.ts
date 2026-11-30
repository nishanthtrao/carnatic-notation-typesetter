// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { parse, render } from '../src/engine';

const HEAD = 'Tala: Adi\nDefaultSpeed: 1\n';
const CYCLE = 'S: s r g m p d n s | s r g m | p d n s ||';
const sizes = (src: string) => parse(src).blocks.filter((b) => b.type === 'space').map((b) => (b as { size?: number }).size);

test('SongBreak with a size at the top is the usual gap for the document', () => {
  expect(sizes(HEAD + ['SongBreak: 40', CYCLE, 'SongBreak', CYCLE, 'SongBreak: 10', CYCLE, 'SongBreak', CYCLE].join('\n'))).toEqual([40, 10, 40]);
});

test('without a size at the top, SongBreak keeps the usual 24px', () => {
  expect(sizes(HEAD + [CYCLE, 'SongBreak', CYCLE].join('\n'))).toEqual([undefined]);
});

test('LyricGap is one value for the whole document', () => {
  const doc = parse(HEAD + 'LyricGap: 8\n' + CYCLE + '\nL: a b c d e f g h\n');
  expect(doc.lyricGap).toBe(8);
  const el = document.createElement('div');
  render(doc, el);
  expect(el.querySelector('style')!.textContent).toContain('.cm-swaras+.cm-lyrics{margin-top:0.5em}');
  const two = parse(HEAD + 'LyricGap: 8\n' + CYCLE + '\nLyricGap: 2\n');
  expect(two.lyricGap).toBe(2);
  expect(two.warnings.some((w) => /whole document/.test(w.message))).toBe(true);
  expect(parse(HEAD + 'LyricGap: 200\n').warnings.some((w) => /LyricGap/.test(w.message))).toBe(true);
});
