// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { parse, render } from '../src/engine';

const HEAD = 'Tala: Adi\nDefaultSpeed: 1\n';
const label = (pref: string) => {
  const doc = parse(HEAD + (pref ? pref + '\n' : '') + 'S: "1." s r g m p d n s');
  return (doc.blocks.find((b) => b.type === 'staff') as { prefs: { label: object } }).prefs.label;
};
const style = (pref: string) => {
  const el = document.createElement('div');
  render(parse(HEAD + pref + '\nS: "1." s r g m p d n s'), el);
  return (el.querySelector('.cm-staff') as HTMLElement).getAttribute('style') || '';
};

test('a colour alone means plain numbers in that colour: not bold, italic or underlined', () => {
  expect(label('LabelPrefs: #000000')).toEqual({ color: '#000000', bold: false, italic: false, underline: false });
  const s = style('LabelPrefs: #000000');
  expect(s).toContain('--cm-label-weight:400');
  expect(s).toContain('--cm-label-style:normal');
  expect(s).toContain('--cm-label-line:none');
});

test('each style is on only when written', () => {
  expect(label('LabelPrefs: 12,black,Bold,Italic,Underline')).toEqual({ size: 12, color: 'black', bold: true, italic: true, underline: true });
  expect(label('LabelPrefs: Italic')).toEqual({ bold: false, italic: true, underline: false });
  expect(style('LabelPrefs: Underline')).toContain('--cm-label-line:underline');
});

test('a later LabelPrefs replaces the earlier one whole', () => {
  const doc = parse(HEAD + 'LabelPrefs: 12,red,Bold\nS: "1." s r g m p d n s\nHeading: "x"\nLabelPrefs: Italic\nS: "2." s r g m p d n s');
  const staffs = doc.blocks.filter((b) => b.type === 'staff') as { prefs: { label: object } }[];
  expect(staffs.map((s) => s.prefs.label)).toEqual([
    { size: 12, color: 'red', bold: true, italic: false, underline: false },
    { bold: false, italic: true, underline: false },
  ]);
});

test('without LabelPrefs the numbers keep their usual look', () => {
  expect(label('')).toEqual({});
});
