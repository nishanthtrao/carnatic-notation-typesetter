import { expect, test } from 'vitest';
import { parse, parseTala } from '../src/engine';

test('Nadai after the tala sets the gati, in any of its spellings', () => {
  for (const o of ['Nadai Tisra', 'Gati Tisra', 'Tisra Nadai', 'Tisra']) {
    const t = parseTala('Adi,' + o);
    expect('error' in t ? null : [t.gati, t.name]).toEqual(['tisra', 'Adi (Tisra Gati)']);
  }
  const k = parseTala('Khanda_Ata,Nadai Misra,Show');
  expect('error' in k ? null : [k.gati, k.name, k.beats]).toEqual(['misra', 'Khanda Jati Ata (Misra Gati)', 14]);
  const c = parseTala('Adi,Nadai Catusra');
  expect('error' in c ? null : c.name).toBe('Adi');
});

test('Tisra Capu is 1 + 2 half-aksharas', () => {
  const t = parseTala('TisraCapu');
  expect('error' in t ? null : [t.name, t.segments, t.innerBars]).toEqual(['Tisra Capu', [0.5, 1], false]);
});

test('a song in tisra nadai lays out 3 swaras a beat from the start', () => {
  const doc = parse('Tala: Adi,Nadai Tisra\nDefaultSpeed: 1\nS: s r g m p d n s r g m p d n s r g m p d n s r g m\n');
  expect(doc.warnings.filter((w) => /avartanam|beats/i.test(w.message))).toEqual([]);
});

test('2 Kalai doubles every part, for Adi and Rupaka capu alike', () => {
  const r = parseTala('RupakaCapu,2 Kalai');
  expect('error' in r ? null : [r.name, r.segments, r.perRow]).toEqual(['Rupaka Capu (2 Kalai)', [2, 2, 2], 1]);
  const a = parseTala('Adi,2Kalai');
  expect('error' in a ? null : [a.name, a.segments]).toEqual(['Adi (2 Kalai)', [8, 4, 4]]);
  const n = parseTala('Adi2Kalai,Nadai Tisra');
  expect('error' in n ? null : n.name).toBe('Adi (2 Kalai, Tisra Gati)');
});
