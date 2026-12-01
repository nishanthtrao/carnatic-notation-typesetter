// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { parse, parseTala, render } from '../src/engine';

const song = (tala: string) => 'Title: "x"\nTala: ' + tala + '\nHeading: "Shown",bold,center,14\nS: s r g m ||\nL: sa ri ga ma ||\n';

describe('one bad line never takes the song down', () => {
  test.each([',', ',,,,', ' ,0', '0', '0+0', '0.1', '0.1+1'])('Tala: %s is a warning on its line', (tala) => {
    expect(() => parseTala(tala)).not.toThrow();
    const doc = parse(song(tala));
    expect(doc.warnings.some((w) => w.line === 2)).toBe(true);
    const el = document.createElement('div');
    render(doc, el);
    expect(el.textContent).toContain('Shown'); // the rest of the song still draws
  });

  test('a tala with real beats still works', () => {
    expect(parseTala('4+2+2')).toMatchObject({ beats: 8 });
    expect(parseTala('0.5+1')).toMatchObject({ beats: 1.5 });
  });

  test('render shows a message instead of throwing', () => {
    const el = document.createElement('div');
    // a document missing everything render relies on
    expect(() => render({} as never, el)).not.toThrow();
    expect(el.textContent).toMatch(/could not be drawn/);
  });
});
