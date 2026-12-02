import { describe, expect, test } from 'vitest';
import { parse } from '../src/engine';
import { splitRagaNames } from '../src/engine/ragaNames';

const meta = (src: string, kind: 'raga' | 'tala') => parse(src).blocks.flatMap((b) => (b.type === 'meta' ? b.items : [])).find((it) => it.kind === kind)!;
const shown = (src: string, kind: 'raga' | 'tala' = 'raga') => {
  const it = meta(src, kind);
  return it.text ?? it.value;
};

describe('the tala in the song details', () => {
  test('RupakaCapu is shown as Rupaka, in every script', () => {
    expect(shown('Tala: RupakaCapu,Show\n', 'tala')).toBe('Rupaka');
    expect(shown('Tala: RupakaCapu,2 Kalai,Show\n', 'tala')).toBe('Rupaka (Vilamba)');
    expect(shown('Language: Kannada\nTala: RupakaCapu,Show\n', 'tala')).toBe('ರೂಪಕ');
    expect(shown('Tala: MisraCapu,Show\n', 'tala')).toBe('Misra Capu');
  });
});

describe('a raga called differently in each tradition', () => {
  test('nATTaikuriMji (Tamil) is nATakuriMji in Kannada, and back', () => {
    expect(shown('Language: Kannada\nRaga: nATTaikuriMji\n')).toBe('ನಾಟಕುರಿಂಜಿ');
    expect(shown('Language: Tamil\nRaga: nATakuriMji\n')).toBe('நாட்டைக்குறிஞ்சி');
    expect(shown('Language: Tamil\nRaga: nATTaikuriMji\n')).toBe('நாட்டைக்குறிஞ்சி');
    expect(shown('Language: Kannada\nRaga: nATTai\n')).toBe('ನಾಟ');
    expect(shown('Language: Tamil\nRaga: nATTai\n')).toMatch(/^நாட்டை$/);
  });
  test('in roman letters the name stays as written', () => {
    expect(shown('Raga: nATTaikuriMji\n')).toBe('nATTaikuriMji');
  });
  test('the melakarta is still found from either name', () => {
    expect(meta('Language: Kannada\nRaga: nATakuriMji\n', 'raga').note).toMatch(/^28 /);
    expect(meta('Raga: nATa\n', 'raga').note).toMatch(/^36 /);
    expect(meta('Language: Tamil\nRaga: nATTaikuriMji\n', 'raga').note).toMatch(/^28 /);
  });
  test('other ragas are untouched', () => {
    expect(shown('Language: Kannada\nRaga: mOhana\n')).toBe('ಮೋಹನ');
  });
});

describe('names given on the Raga line', () => {
  test('the name for the song\'s language is shown', () => {
    expect(shown('Language: Kannada\nRaga: kAMbhOji, Kannada kAMbOdhi\n')).toBe('ಕಾಂಬೋಧಿ');
    expect(shown('Language: Telugu\nRaga: kAMbhOji, Kannada kAMbOdhi\n')).toBe('కాంభోజి');
    expect(shown('Raga: kAMbhOji, English Kambhoji\n')).toBe('Kambhoji');
  });
  test('they win over the built-in names', () => {
    expect(shown('Language: Kannada\nRaga: nATTaikuriMji, Kannada nATTaikuraMji\n')).toBe('ನಾಟ್ಟೈಕುರಂಜಿ');
  });
  test('a comma that is not followed by a language stays part of the name', () => {
    expect(splitRagaNames('kalyANi, audava')).toEqual({ name: 'kalyANi, audava', names: {} });
    expect(splitRagaNames('nATTaikuriMji, Kannada nATakuriMji, Telugu nATakuraMji')).toEqual({ name: 'nATTaikuriMji', names: { kannada: 'nATakuriMji', telugu: 'nATakuraMji' } });
    expect(parse('Raga: nATTaikuriMji, Kannada nATakuriMji\n').warnings).toEqual([]);
  });
});
