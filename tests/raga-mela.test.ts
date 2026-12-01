// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { parse, render } from '../src/engine';
import { melaInfo } from '../src/engine/ragaMela';

const noteOf = (src: string) => parse(src).blocks.flatMap((b) => (b.type === 'meta' ? b.items : [])).find((it) => it.kind === 'raga')?.note;
const sheet = (src: string) => {
  const el = document.createElement('div');
  render(parse(src), el);
  return el.textContent!.replace(/\s+/g, ' ');
};

describe('the raga with its melakarta', () => {
  test('a melakarta, a janya, however the name is spelled', () => {
    expect(melaInfo('mAyAmALavagauLa')).toMatchObject({ mela: 15, melakarta: true });
    expect(melaInfo('mayamalavagowla')).toMatchObject({ mela: 15, melakarta: true });
    expect(melaInfo('mohana')).toMatchObject({ mela: 28, melakarta: false, parentName: 'Harikāmbhōji' });
    expect(melaInfo('Mohanam')).toMatchObject({ mela: 28, melakarta: false });
    expect(melaInfo('Shankarabharanam')).toMatchObject({ mela: 29, melakarta: true });
    expect(melaInfo('kalyani')).toMatchObject({ mela: 65, melakarta: true });
    expect(melaInfo('hamsadhwani')).toMatchObject({ mela: 29, melakarta: false });
  });
  test('unknown names, Hindustani ragas and empty values get nothing', () => {
    expect(melaInfo('Not a raga at all')).toBeNull();
    expect(melaInfo('')).toBeNull();
    expect(melaInfo('Darbari Kanada')).toBeNull();
  });
  test('in English: "(15 melakarta)" and "(28 Harikāmbhōji janya)"', () => {
    expect(noteOf('Raga: mAyAmALavagauLa\n')).toBe('15 melakarta');
    expect(noteOf('Raga: mohana\n')).toBe('28 Harikāmbhōji janya');
    expect(sheet('Raga: mohana\nS: s r g p ||\n')).toContain('mohana (28 Harikāmbhōji janya)');
  });
  test('in each script, with the melakarta named in that script', () => {
    expect(noteOf('Language: Kannada\nRaga: mOhana\n')).toBe('28 ಹರಿಕಾಂಭೋಜಿ ಜನ್ಯ');
    expect(noteOf('Language: Kannada\nRaga: mAyAmALavagauLa\n')).toBe('15 ಮೇಳಕರ್ತ');
    expect(noteOf('Language: Telugu\nRaga: mOhana\n')).toMatch(/^28 .+ జన్య$/);
    expect(noteOf('Language: Tamil\nRaga: mOhanam\n')).toMatch(/^28 .+ ஜன்யம்$/);
    expect(noteOf('Language: Malayalam\nRaga: mOhanam\n')).toMatch(/^28 .+ ജന്യം$/);
    expect(noteOf('Language: Sanskrit\nRaga: mOhana\n')).toMatch(/^28 .+ जन्य$/);
  });
  test('a raga line with its own note in brackets is left alone', () => {
    expect(noteOf('Raga: mohana (audava)\n')).toBeUndefined();
  });
  test('SongInfo: Raga NoMela leaves it out; Raga Mela brings it back', () => {
    expect(sheet('SongInfo: Raga Center NoMela\nRaga: mohana\nS: s ||\n')).not.toContain('janya');
    expect(sheet('SongInfo: Raga Center NoMela\nSongInfo: Raga Center Mela\nRaga: mohana\nS: s ||\n')).toContain('janya');
    expect(parse('SongInfo: Raga Center NoMela\n').warnings).toEqual([]);
  });
});
