import { describe, expect, test } from 'vitest';
import { RAGAS } from '../src/lib/ragaData';
import { parse } from '../src/engine';
import { fillScales, scaleEdit, scaleOf, withoutScales } from '../src/lib/raga-scale';

/** The text after line `index` was changed from `before`. */
const after = (text: string, index: number, before = '') => {
  const e = scaleEdit(text, index, before);
  return e && e.kind !== 'unknown' ? text.slice(0, e.start) + e.text + text.slice(e.end) : e;
};
const MAYA = "Arohana: s r1 g3 m1 p d1 n3 s'\nAvarohana: s' n3 d1 p m1 g3 r1 s";
const MOHANA = "Arohana: s r2 g3 p d2 s'\nAvarohana: s' d2 p g3 r2 s";

describe("a Raga line's arohana and avarohana", () => {
  test('are added under it, however the name is spelled', () => {
    for (const n of ['mOhanam', 'Mohana', 'mohanam', 'mOhanam, Kannada mOhana', 'Mohanam (janya)'])
      expect(after('Title: "x"\nRaga: ' + n + '\nS: s r', 1)).toBe('Title: "x"\nRaga: ' + n + '\n' + MOHANA + '\nS: s r');
    expect(after('Raga: mOhanam', 0)).toBe('Raga: mOhanam\n' + MOHANA);
  });
  test('every raga in the list is found by its typed name, and its scale has no problems', () => {
    for (const [name, typed] of RAGAS) {
      const e = scaleEdit('Raga: ' + typed, 0, '');
      expect(e?.kind, name).toBe('added');
      expect(parse(after('Raga: ' + typed, 0) as string).warnings, name).toEqual([]);
    }
  });
  test('names that look alike keep their own scale', () => {
    expect(scaleOf('kAnaDa')!.aro).toBe("s r2 g2 m1 d2 n2 s'");
    expect(scaleOf('kannaDa')!.aro).toBe("s r2 g3 m1 p m1 d2 n3 s'");
    expect(scaleOf('Kalavati')!.name).not.toBe(scaleOf('Kalavathi')!.name);
  });
  test('follow the raga when it is changed', () => {
    expect(after('Raga: mOhanam\n' + MAYA + '\nComposer: x', 0, 'Raga: mAyAmALavagauLa')).toBe('Raga: mOhanam\n' + MOHANA + '\nComposer: x');
    expect(after('Raga: mOhanam\nComposer: x\n' + MAYA.replace(/ /g, '  '), 0, 'Raga: mAyAmALavagauLa')).toContain("s r2 g3 p d2 s'");
  });
  test("someone's own scale is never touched", () => {
    const own = 'Raga: mOhanam\nArohana: s r1 g3\nAvarohana: g3 r1 s';
    expect(after(own, 0)).toBeNull();
    expect(after(own, 0, 'Raga: mAyAmALavagauLa')).toBeNull();
    expect(after('Raga: mOhanam\nArohana: s r1 g3', 0)).toBeNull();
    expect(after("Arohana: s r2\nAvarohana: r2 s\nRaga: mOhanam", 2)).toBeNull();
    expect(after('Raga: mOhanam\n# Arohana: s r2', 0)).toBeNull();
  });
  test('nothing for an unknown raga, other lines, or only another spelling', () => {
    expect(after('Raga: rAgamAlikA', 0)).toBeNull();
    expect(after('Raga: ', 0)).toBeNull();
    expect(after('# Raga: mOhanam', 0)).toBeNull();
    expect(after('Heading: "mOhanam"', 0)).toBeNull();
    expect(after('Raga: Mohanam', 0, 'Raga: mohana')).toBeNull();
    expect(after('Raga: mOhanam', 0, 'Raga: mOhanam')).toBeNull();
  });
  test("an unknown raga over the old raga's scale is pointed out, not changed", () => {
    expect(scaleEdit('Raga: xyzzy\n' + MAYA, 0, 'Raga: mAyAmALavagauLa')).toEqual({ kind: 'unknown', raga: 'xyzzy' });
  });
  test('a misspelt name in between does not leave the old scale behind', () => {
    const now = 'Raga: kAmbhOji\n' + MAYA;
    expect(scaleEdit(now, 0, 'Raga: kAmbOdi')).toBeNull(); // nothing says the scale is old
    expect(scaleEdit(now, 0, 'Raga: kAmbOdi', ['Raga: mAyAmALavagauLa'])).toMatchObject({ kind: 'changed', raga: scaleOf('kAmbhOji')!.name });
    expect(scaleEdit(now, 0, '', ['Raga: mAyAmALavagauLa'])?.kind).toBe('changed'); // the line emptied and typed again
    const own = 'Raga: kAmbhOji\nArohana: s r1 g3\nAvarohana: g3 r1 s';
    expect(scaleEdit(own, 0, 'Raga: kAmbOdi', ['Raga: mAyAmALavagauLa'])).toBeNull(); // their own
  });
  test('each raga of a ragamalika gets its own', () => {
    const t = 'Raga: mAyAmALavagauLa\n' + MAYA + '\nS: s r g m\nRaga: mOhanam\nS: s r g p';
    expect(after(t, 4)).toBe('Raga: mAyAmALavagauLa\n' + MAYA + '\nS: s r g m\nRaga: mOhanam\n' + MOHANA + '\nS: s r g p');
    // directly under the first raga's scale
    expect(after('Raga: mAyAmALavagauLa\n' + MAYA + '\nRaga: mOhanam', 3)).toBe('Raga: mAyAmALavagauLa\n' + MAYA + '\nRaga: mOhanam\n' + MOHANA);
  });
});

describe('a scanned page that names only the raga', () => {
  const SCAN = 'Language: Kannada\n# ── Title and song details ──\nHeading: "x",bold,center,18\nRaga: mOhanam\nComposer: tyAgarAja\n\nS: s r g p';
  test('gets the scale, and says which was added', () => {
    const r = fillScales(SCAN);
    expect(r.text).toBe(SCAN.replace('Raga: mOhanam', 'Raga: mOhanam\n' + MOHANA));
    expect(r.filled.map((f) => f.raga)).toEqual(['Mōhanam']);
    expect(r.unknown).toEqual([]);
    expect(withoutScales(r.text, r.filled)).toBe(SCAN); // what the AI app wrote, for its line numbers
  });
  test("a scale on the page is kept as it is, and an unknown raga is named", () => {
    const own = "Raga: mOhanam\nArohana: s r g p\nAvarohana: p g r s\nS: s";
    expect(fillScales(own)).toMatchObject({ text: own, filled: [], unknown: [] });
    expect(fillScales('Raga: xyzzy\nS: s')).toMatchObject({ text: 'Raga: xyzzy\nS: s', filled: [], unknown: ['xyzzy'] });
    expect(fillScales('Raga: xyzzy\nArohana: s r\nS: s').unknown).toEqual([]);
    expect(fillScales('S: s r g').text).toBe('S: s r g');
  });
  test('correcting the raga changes the added scale; edited or deleted ones stay so', () => {
    const r = fillScales(SCAN);
    const fixed = fillScales(r.text.replace('mOhanam', 'mAyAmALavagauLa'), r);
    expect(fixed.text).toBe(SCAN.replace('Raga: mOhanam', 'Raga: mAyAmALavagauLa\n' + MAYA));
    const edited = r.text.replace('g3 p d2', 'g3 m1 p d2');
    expect(fillScales(edited, r)).toMatchObject({ text: edited, filled: [] });
    expect(fillScales(SCAN, r)).toMatchObject({ text: SCAN, filled: [] });
    expect(fillScales(SCAN, fillScales(SCAN, r)).text).toBe(SCAN); // and does not come back later
    expect(fillScales(r.text, r)).toEqual(r); // nothing changed
  });
  test('every raga of a ragamalika', () => {
    const r = fillScales('Raga: mOhanam\nS: s r g\nRaga: mAyAmALavagauLa\nS: s r');
    expect(r.text).toBe('Raga: mOhanam\n' + MOHANA + '\nS: s r g\nRaga: mAyAmALavagauLa\n' + MAYA + '\nS: s r');
    expect(r.filled.length).toBe(2);
  });
});
