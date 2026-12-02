import { describe, expect, test } from 'vitest';
import { alignLineAt, alignText, changedRange, keepCursor } from '../src/lib/align';

const SONG = ['Title: "x"', 'Tala: Adi', 'S: s r g m | p d | n s ||', 'L: sAmaja vara ga mana | a b | c d ||', '', 'S: s r g m | p d | n s ||', 'L: aa bbbb c d | e f | g h ||'].join('\n');

describe('Align line', () => {
  test('aligns only the S and L lines the cursor is on, from either of them', () => {
    const all = alignText(SONG).split('\n');
    const fromS = alignLineAt(SONG, 5)!.split('\n');
    const fromL = alignLineAt(SONG, 6)!.split('\n');
    expect(fromS).toEqual(fromL);
    expect(fromS.slice(5)).toEqual(all.slice(5));
    expect(fromS.slice(0, 5)).toEqual(SONG.split('\n').slice(0, 5)); // the first S/L pair is untouched
  });
  test('is null away from S and L lines', () => {
    expect(alignLineAt(SONG, 0)).toBeNull();
    expect(alignLineAt(SONG, 4)).toBeNull();
    expect(alignLineAt('L: a b', 0)).toBeNull();
  });
});

describe('the cursor after aligning', () => {
  test('stays on the same swara of the same line', () => {
    const after = alignText(SONG);
    const pos = SONG.indexOf('p d | n s ||\nL: aa'); // on the second S line, at p
    const at = keepCursor(SONG, after, pos);
    const line = after.slice(after.lastIndexOf('\n', at - 1) + 1).split('\n')[0];
    expect(line.startsWith('S:')).toBe(true);
    expect(after[at]).toBe('p');
    expect(after.slice(0, at).split('\n').length).toBe(SONG.slice(0, pos).split('\n').length);
  });
  test('only the changed part is replaced', () => {
    const before = 'abc  def\nxyz';
    const after = 'abc    def\nxyz';
    const r = changedRange(before, after);
    expect(before.slice(0, r.start) + r.text + before.slice(r.end)).toBe(after);
    expect(r.text.length).toBeLessThan(4);
  });
});

test('Align keeps lyrics past the last swara instead of dropping them', () => {
  const out = alignText('S: s r g ||\nL: a b c d e');
  expect(out.split('\n')[1].replace(/\s+/g, ' ')).toBe('L: a b c d e');
});
