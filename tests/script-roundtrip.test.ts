import { test, expect } from 'vitest';
import { transliterate, fromScript } from '../src/engine/translit';
import { examples } from '../src/engine/examples';
import { RAGAS } from '../src/lib/ragaData';
// every lyric word in the examples and every raga name, written in each script and
// pasted back, must come out written the same way
test('words pasted back from an Indian script come out the same', () => {
  const words = new Set<string>();
  for (const ex of examples) for (const l of ex.text.split('\n')) if (/^\s*L\s*:/i.test(l)) l.replace(/^\s*L\s*:/i, '').split(/\s+/).forEach((w) => /^[A-Za-z~_]+$/.test(w) && w.length > 1 && words.add(w.replace(/_/g, '')));
  for (const r of RAGAS) for (const w of r[1].split(/\s+/)) if (/^[A-Za-z]+$/.test(w)) words.add(w);
  const bad: string[] = [];
  for (const lang of ['kannada', 'telugu', 'tamil', 'malayalam', 'devanagari'])
    for (const w of words) { const sc = transliterate(w, { lang } as never); const again = transliterate(fromScript(sc), { lang } as never); if (again !== sc) bad.push(lang + ' ' + w + ' ' + sc + ' ' + again); }
  expect(bad).toEqual([]);
});

test('a Tamil mark after a cluster belongs to its first letter (ப்ரு³ is bR)', () => {
  expect(fromScript('ப்ரு³ந்தா³வனி')).toMatch(/^bR/);
});
