// JoinCommas: On — two commas drawn as a ; — run with: npm test
import { describe, expect, test } from 'vitest';
import { parse } from '../src/engine/parser';
import { complete } from '../src/lib/directives';
import type { StaffBlock } from '../src/engine/types';

const ON = 'JoinCommas: On\n';
const staffs = (src: string) => parse(src).blocks.filter((b): b is StaffBlock => b.type === 'staff');
const swaras = (src: string) => staffs(src).flatMap((b) => b.rows.map((r) => r.events.map((e) => (e.kind === 'swara' ? e.display : e.text)).join(' ')));
const lyrics = (src: string, line = 0) => staffs(src).flatMap((b) => b.rows.map((r) => (r.lyricLines[line] || []).map((l) => l.text).join(' ')));
const ADI = 'Tala: Adi\nDefaultSpeed: 1\nAvartanamsPerLine: 1\n';

describe('JoinCommas', () => {
  test('is off unless asked for', () => {
    expect(swaras(ADI + 'S: s r , , p d n s')).toEqual(['s r , , p d n s']);
    expect(swaras(ADI + ON + 'JoinCommas: Off\nS: s r , , p d n s')).toEqual(['s r , , p d n s']);
  });
  test('two commas become a ; and the two dots or dashes under them one', () => {
    const s = 'S: s r , , p d n s\n';
    expect(swaras(ADI + ON + s)).toEqual(['s r ; p d n s']);
    expect(lyrics(ADI + ON + s + 'L: a b . . e f g h')).toEqual(['a b . e f g h']);
    expect(lyrics(ADI + ON + s + 'L: a b - - e f g h')).toEqual(['a b - e f g h']);
    expect(lyrics(ADI + ON + 'SmartLyricMode\n' + s + 'L: a b . . e f g h')).toEqual(['a b . e f g h']);
    expect(lyrics(ADI + ON + s + 'L: a b . . e f g h\nL: i j _ _ k l m n', 1)).toEqual(['i j k l m n']);
  });
  test('never across the end of an anga or an avartanam', () => {
    // Adi at speed 1: the laghu holds 8 matras
    expect(swaras(ADI + ON + 'S: s r g m p d n , , s n d p m g r')).toEqual(['s r g m p d n , , s n d p m g r']);
    expect(swaras(ADI + ON + 'S: s r g m p d , , , , s n d p m g')).toEqual(['s r g m p d ; ; s n d p m g']);
    expect(swaras(ADI + ON + 'S: s r g m p d n s s n d p m g r , , s')).toEqual(['s r g m p d n s s n d p m g r ,', ', s']);
  });
  test('a ; or a dheerga across an anga is still split', () => {
    expect(swaras(ADI + ON + 'S: s r g m p d n ; s n d p m g r')).toEqual(swaras(ADI + 'S: s r g m p d n ; s n d p m g r'));
    expect(swaras(ADI + ON + 'S: s r g m p d n sa s n d p m g r')[0]).toMatch(/^s r g m p d n s , s/);
  });
  test.each(['Adi', 'Rupaka', 'MisraCapu', 'KhandaCapu', 'RupakaCapu', 'Tisra_Triputa', 'Khanda_Ata', 'Catusra_Dhruva', 'Misra_Jhampa', 'Adi2Kalai', 'Tisra_Adi'])('no pause runs over an anga in %s, and nothing else moves', (tala) => {
    for (const speed of [0, 1, 2]) {
      const src = 'Tala: ' + tala + '\nDefaultSpeed: ' + speed + '\n';
      const line = 'S: s ' + ', '.repeat(150) + 's';
      const [on, off] = [ON, ''].map((d) => staffs(src + d + line)[0]);
      const ends: number[] = [];
      let acc = 0;
      while (acc < 200) for (const g of off.tala!.segments!) ends.push((acc += g));
      const time = (b: StaffBlock) => b.rows.reduce((n, r) => n + r.events.reduce((m, e) => m + e.dur, 0), 0);
      expect(time(on)).toBeCloseTo(time(off), 6);
      expect(on.rows.map((r) => r.markers)).toEqual(off.rows.map((r) => r.markers));
      let t = 0;
      for (const r of on.rows) for (const e of r.events) {
        // (a single comma can be longer than an anga of a capu tala at speed 0)
        if (e.text === ';') for (const x of ends) expect(x > t + 1e-6 && x < t + e.dur - 1e-6).toBe(false);
        t += e.dur;
      }
    }
  });
  test('an odd comma stays off the beat', () => {
    expect(swaras(ADI + ON + 'S: s , , , p d n s')).toEqual(['s , ; p d n s']);
    expect(swaras(ADI + ON + 'S: sa , , , p d n')).toEqual(['sa ; , p d n']);
  });
  test('commas with their own syllable, in another speed or after a phrase end are left alone', () => {
    expect(swaras(ADI + ON + 'S: s r , , p d n s\nL: a b . c e f g h')).toEqual(['s r , , p d n s']);
    expect(swaras(ADI + ON + 'S: s r , ( , p ) d n s')).toEqual(['s r , , p d n s']);
    expect(swaras(ADI + ON + 'S: s r ,- , p d n s')).toEqual(['s r , , p d n s']);
    expect(swaras(ADI + ON + 'S: s r ( , , p d ) n s')).toEqual(['s r ; p d n s']);
  });
  test('Tala: Manual: not across a bar as typed', () => {
    expect(swaras('Tala: Manual\n' + ON + 'S: s , , | r , | , g')).toEqual(['s ; r , , g']);
  });
  test('says what it takes, and completes', () => {
    expect(parse(ON + 'S: s').warnings).toEqual([]);
    expect(parse('JoinCommas: maybe\nS: s').warnings[0].message).toBe('JoinCommas should be On or Off');
    expect(complete('jo')).toEqual({ remove: 2, insert: 'JoinCommas: ' });
  });
});
