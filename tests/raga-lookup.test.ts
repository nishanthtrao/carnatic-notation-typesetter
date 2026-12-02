import { describe, expect, test } from 'vitest';
import { parse } from '../src/engine';
import { listSpelling, melaInfo } from '../src/engine/ragaMela';
import { RAGAS } from '../src/lib/ragaData';

const raga = (src: string) => parse(src).blocks.flatMap((b) => (b.type === 'meta' ? b.items : [])).find((i) => i.kind === 'raga')!;
const shown = (lang: string, value: string) => {
  const it = raga(`Language: ${lang}\nRaga: ${value}\n`);
  return `${it.text ?? it.value} (${it.note ?? ''})`;
};

describe('the raga a name means', () => {
  test('near-twins in the list stay apart', () => {
    expect(melaInfo('Kannada')?.mela).toBe(29);
    expect(melaInfo('kannaDa')?.mela).toBe(29);
    expect(melaInfo('Kanada')?.mela).toBe(22);
    expect(melaInfo('Kalavathi')?.mela).toBe(31);
    expect(melaInfo('Kalavati')?.mela).toBe(16);
    expect(melaInfo('Srimati')?.mela).toBe(8);
    expect(melaInfo('SrImati')?.mela).toBe(2);
    expect(melaInfo('Poornalalitha')?.mela).toBe(41);
    expect(melaInfo('jIvanthikA')?.mela).toBe(48);
  });
  test('loose spellings still work', () => {
    expect(melaInfo('thodi')?.mela).toBe(8);
    expect(melaInfo('Shankarabharanam')?.mela).toBe(29);
    expect(melaInfo('Mohanam')?.mela).toBe(28);
  });
  test('every raga in the list finds its own melakarta, by name and as typed', () => {
    const wrong = RAGAS.filter(([, , , , , kind]) => kind !== 2).flatMap(([name, typed, , , mela, kind]) =>
      [name, typed].filter((n) => {
        const m = melaInfo(n);
        return m?.mela !== mela && !(kind === 1 && m?.melakarta);
      }),
    );
    expect(wrong).toEqual([]);
  });
});

describe('a raga written as an English word', () => {
  test('is printed in the list spelling, as books write it', () => {
    expect(shown('Kannada', 'Kalyani')).toBe('ಕಲ್ಯಾಣಿ (65 ಮೇಳಕರ್ತ)');
    expect(shown('Kannada', 'Mohana')).toBe('ಮೋಹನ (28 ಹರಿಕಾಂಭೋಜಿ ಜನ್ಯ)');
    expect(shown('Kannada', 'Kannada')).toBe('ಕನ್ನಡ (29 ಧೀರಶಂಕರಾಭರಣಂ ಜನ್ಯ)');
    expect(shown('Telugu', 'Hindolam')).toBe('హిందోళం (20 నటభైరవి జన్య)');
    expect(shown('Tamil', 'Bhairavi')).toBe('பை⁴ரவி (20 நடபை⁴ரவி ஜன்யம்)');
  });
  test('names in the scheme and English songs are left as typed', () => {
    expect(listSpelling('mohana')).toBeNull();
    expect(listSpelling('mOhanaM')).toBeNull();
    expect(listSpelling('Not A Raga')).toBeNull();
    expect(shown('Kannada', 'mohana')).toBe('ಮೊಹನ (28 ಹರಿಕಾಂಭೋಜಿ ಜನ್ಯ)');
    expect(raga('Raga: Kalyani\n').text).toBeUndefined();
  });
  test('keeps the final m only when it was written', () => {
    expect(listSpelling('Mohana')).toBe('mOhana');
    expect(listSpelling('Mohanam')).toBe('mOhanaM');
  });
});

describe('the melakarta in the regional name', () => {
  test('Kannada and Telugu say calanATa, Tamil calanATTai', () => {
    expect(shown('Kannada', 'nATTai')).toBe('ನಾಟ (36 ಚಲನಾಟ ಜನ್ಯ)');
    expect(shown('Telugu', 'nATTai')).toBe('నాట (36 చలనాట జన్య)');
    expect(shown('Tamil', 'nATTai')).toBe('நாட்டை (36 சலனாட்டை ஜன்யம்)');
  });
});

describe('regional ragas by their English spelling', () => {
  test('Natakurinji is found, in the song details and in the raga search', async () => {
    const { findRagas } = await import('../src/lib/ragas');
    expect(shown('Kannada', 'Natakurinji')).toBe('ನಾಟಕುರಿಂಜಿ (28 ಹರಿಕಾಂಭೋಜಿ ಜನ್ಯ)');
    expect(shown('Tamil', 'Natakurinji')).toBe('நாட்டைக்குறிஞ்சி (28 ஹரிகாம்போ⁴ஜி ஜன்யம்)');
    expect(findRagas('Natakurinji')[0]?.name).toBe('Nāttai Kurinji');
  });
});

describe('a Tamil nasal at the end of a lyric syllable', () => {
  const lyrics = (l: string) =>
    (JSON.stringify(parse('Language: Tamil\nTala: Adi\nS: s r g m p d n s ||\nL: ' + l + ' ||\n')).match(/"text":"[^"]*"/g) ?? []).map((t) => t.slice(8, -1));
  test('takes the nasal of the next syllable, past pauses and _', () => {
    expect(lyrics('saM gI taM paM , ca maM a').slice(0, 8)).toEqual(['ஸங்', 'கீ³', 'தம்', 'பஞ்', ',', 'ச', 'மம்', 'அ']);
    expect(lyrics('saM_gI _ _ _ _ _ _ _')[0]).toBe('ஸங்_கீ³');
  });
});
