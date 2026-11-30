// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { parse, render } from '../src/engine';

const HEAD = 'Tala: Adi\nDefaultSpeed: 1\n';

describe('LabelPrefs', () => {
  test('size, colour, bold and upright reach the sangati number', () => {
    const doc = parse(HEAD + ['LabelPrefs: 12,black,Bold,Upright', 'S: "1." s r g m p d n s'].join('\n'));
    const st = doc.blocks.find((b) => b.type === 'staff') as { prefs: { label: object } };
    expect(st.prefs.label).toEqual({ size: 12, color: 'black', bold: true, italic: false });
    const el = document.createElement('div');
    render(doc, el);
    const style = (el.querySelector('.cm-staff') as HTMLElement).getAttribute('style') || '';
    expect(style).toContain('--cm-label-weight:700');
    expect(style).toContain('--cm-label-style:normal');
    expect(el.querySelector('.cm-label .cm-lt')!.textContent).toBe('1.');
  });
  test('without LabelPrefs nothing changes', () => {
    const doc = parse(HEAD + 'S: "1." s r g m p d n s');
    expect((doc.blocks.find((b) => b.type === 'staff') as { prefs: { label: object } }).prefs.label).toEqual({});
  });
});
