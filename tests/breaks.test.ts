// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { parse, render } from '../src/engine';

const HEAD = 'Tala: Adi\nDefaultSpeed: 1\n';
const CYCLE = "S: s r g m p d n s' | s' n d p | m g r s ||";
const staffs = (text: string) => parse(HEAD + text).blocks.filter((b) => b.type === 'staff');
const rowSwaras = (text: string) =>
  staffs(text).flatMap((s) => (s.type === 'staff' ? s.rows.map((r) => r.events.filter((e) => e.kind === 'swara').length) : []));
const kinds = (text: string) => parse(HEAD + text).blocks.map((b) => b.type);

describe('LineBreak in the usual (automatic) layout', () => {
  test('starts a new line where it is written', () => {
    expect(rowSwaras(['AvartanamsPerLine: 2', CYCLE, 'LineBreak', CYCLE].join('\n'))).toEqual([16, 16]);
  });
  test('the lines after it hold AvartanamsPerLine cycles again, counted from the break', () => {
    expect(rowSwaras(['AvartanamsPerLine: 2', CYCLE, 'LineBreak', CYCLE, CYCLE, CYCLE].join('\n'))).toEqual([16, 32, 16]);
  });
  test('in the middle of a cycle: the next line finishes that cycle', () => {
    const text = ["S: s r g m p d n s' |", 'LineBreak', "S: s' n d p | m g r s ||", CYCLE].join('\n');
    expect(rowSwaras(text)).toEqual([8, 8, 16]);
  });
  test('does nothing before any notation', () => {
    expect(rowSwaras(['LineBreak', CYCLE].join('\n'))).toEqual([16]);
  });
});

describe('SongBreak', () => {
  test('starts a new block with a blank line before it', () => {
    expect(kinds([CYCLE, 'SongBreak', CYCLE].join('\n'))).toEqual(['staff', 'space', 'staff']);
  });
  test('twice: a bigger gap', () => {
    expect(kinds([CYCLE, 'SongBreak', 'SongBreak', CYCLE].join('\n'))).toEqual(['staff', 'space', 'space', 'staff']);
  });
  test('before a heading too, and more SongBreaks give more space', () => {
    expect(kinds([CYCLE, 'L: a b', 'SongBreak', 'Heading: "caraNam"', CYCLE].join('\n'))).toEqual(['staff', 'space', 'heading', 'staff']);
    expect(kinds([CYCLE, 'SongBreak', 'SongBreak', 'SongBreak', 'Heading: "caraNam"'].join('\n'))).toEqual(['staff', 'space', 'space', 'space', 'heading']);
  });
  test('nothing at the very start or end, or before a page break', () => {
    expect(kinds([CYCLE, 'SongBreak'].join('\n'))).toEqual(['staff']);
    expect(kinds(['SongBreak', CYCLE].join('\n'))).toEqual(['staff']);
    expect(kinds([CYCLE, 'SongBreak', 'Pagebreak', CYCLE].join('\n'))).toEqual(['staff', 'pagebreak', 'staff']);
  });
  test('starts the tala afresh', () => {
    expect(rowSwaras(["S: s r g m p d n s' |", 'SongBreak', CYCLE].join('\n'))).toEqual([8, 16]);
  });
});

describe('SongBreak with a size', () => {
  const spaces = (src: string) => parse(HEAD + src).blocks.filter((b) => b.type === 'space');
  test('without a number the usual gap, with one the size in px', () => {
    expect(spaces([CYCLE, 'SongBreak', CYCLE].join('\n'))).toEqual([{ type: 'space', songBreak: true }]);
    expect(spaces([CYCLE, 'SongBreak: 40', CYCLE].join('\n'))).toEqual([{ type: 'space', songBreak: true, size: 40 }]);
  });
  test('mm and in are turned into px; each SongBreak keeps its own size', () => {
    const s = spaces([CYCLE, 'SongBreak: 10mm', 'SongBreak: 0.5in', 'SongBreak', 'Heading: "x"'].join('\n')) as { size?: number }[];
    expect(s.map((b) => b.size && Math.round(b.size))).toEqual([38, 48, undefined]);
  });
  test('a bad size warns and falls back to the usual gap', () => {
    const doc = parse(HEAD + [CYCLE, 'SongBreak: lots', CYCLE].join('\n'));
    expect(doc.blocks.filter((b) => b.type === 'space')).toEqual([{ type: 'space', songBreak: true }]);
    expect(doc.warnings.some((w) => /SongBreak/.test(w.message))).toBe(true);
  });
  test('the size is drawn as a height in em, so it scales with the sheet', () => {
    const el = document.createElement('div');
    render(parse(HEAD + [CYCLE, 'SongBreak: 40', CYCLE].join('\n')), el);
    expect((el.querySelector('.cm-break') as HTMLElement).style.height).toBe('2.5em');
  });
});

describe('lyric fillers', () => {
  test('a dot is centred under its swara, a syllable starts with it', () => {
    const el = document.createElement('div');
    render(parse(HEAD + ['S: s r g m p d n s', 'L: sa . ri . ga . ma .'].join('\n')), el);
    const lyr = [...el.querySelectorAll('.cm-lyrics .cm-lyr')];
    expect(lyr.filter((x) => x.classList.contains('cm-fill')).map((x) => x.textContent)).toEqual(['.', '.', '.', '.']);
    expect(lyr.find((x) => x.textContent === 'sa')!.classList.contains('cm-fill')).toBe(false);
  });
});
