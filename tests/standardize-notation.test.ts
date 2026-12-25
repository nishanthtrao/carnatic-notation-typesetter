// StandardizeNotation: On — two commas drawn as a ; — run with: npm test
import { describe, expect, test } from 'vitest';
import { parse } from '../src/engine/parser';
import { assistModeFor } from '../src/dialogs/AssistDialog';
import { tipAt } from '../src/lib/directive-tips';
import { complete, DIRECTIVES } from '../src/lib/directives';
import { highlight } from '../src/lib/highlight';
import type { StaffBlock } from '../src/engine/types';

const ON = 'StandardizeNotation: On\n';
const staffs = (src: string) => parse(src).blocks.filter((b): b is StaffBlock => b.type === 'staff');
const swaras = (src: string) => staffs(src).flatMap((b) => b.rows.map((r) => r.events.map((e) => (e.kind === 'swara' ? e.display : e.text)).join(' ')));
const lyrics = (src: string, line = 0) => staffs(src).flatMap((b) => b.rows.map((r) => (r.lyricLines[line] || []).map((l) => l.text).join(' ')));
const ADI = 'Tala: Adi\nDefaultSpeed: 1\nAvartanamsPerLine: 1\n';

describe('StandardizeNotation', () => {
  test('is off unless asked for', () => {
    expect(swaras(ADI + 'S: s r , , p d n s')).toEqual(['s r , , p d n s']);
    expect(swaras(ADI + ON + 'StandardizeNotation: Off\nS: s r , , p d n s')).toEqual(['s r , , p d n s']);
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
    // long runs, and short swaras held for 0 to 6 commas at every place in the cycle
    const mixed = Array.from({ length: 60 }, (_, i) => 'srgmpdn'[i % 7] + ' ' + ', '.repeat((i * 5) % 7)).join('');
    for (const speed of [0, 1, 2]) for (const lang of ['English', 'Diacritics', 'Kannada']) for (const line of ['S: s ' + ', '.repeat(150) + 's', 'S: ' + mixed]) {
      const src = 'Language: ' + lang + '\nTala: ' + tala + '\nDefaultSpeed: ' + speed + '\n';
      const [on, off] = [ON, ''].map((d) => staffs(src + d + line)[0]);
      const ends: number[] = [];
      let acc = 0;
      while (acc < 200) for (const g of off.tala!.segments!) ends.push((acc += g));
      const time = (b: StaffBlock) => b.rows.reduce((n, r) => n + r.events.reduce((m, e) => m + e.dur, 0), 0);
      expect(time(on)).toBeCloseTo(time(off), 6);
      expect(on.rows.map((r) => r.markers)).toEqual(off.rows.map((r) => r.markers));
      expect(on.rows.length).toBeGreaterThan(0);
      let t = 0;
      for (const r of on.rows) for (const e of r.events) {
        // (a single comma can be longer than an anga of a capu tala at speed 0)
        if (e.text === ';' || e.long) for (const x of ends) expect(x > t + 1e-6 && x < t + e.dur - 1e-6).toBe(false);
        t += e.dur;
      }
    }
  });
  test('an odd comma stays off the beat', () => {
    expect(swaras(ADI + ON + 'S: s , , , p d n s')).toEqual(['s , ; p d n s']);
    expect(swaras(ADI + ON + 'S: sa , , , p d n')).toEqual(['sa ; , p d n']);
  });
  describe('except in English, the first comma makes a short swara long', () => {
    const KN = 'Language: Kannada\n' + ADI + ON;
    test.each(['Kannada', 'Telugu', 'Tamil', 'Malayalam', 'Sanskrit', 'Diacritics'])('%s, every swara', (lang) => {
      for (const n of 'srgmpdn') {
        const ev = (line: string) => staffs('Language: ' + lang + '\n' + ADI + ON + 'S: ' + line)[0].rows[0].events.map((e) => [e.kind, e.note, e.long, e.text, e.dur, e.octave, e.gamaka]);
        expect(ev(n + ' , , , p d n s')).toEqual(ev(n + 'A , , p d n s'.replace('A', n === 'r' || n === 'n' ? 'I' : 'A')));
        expect(ev(n + "'~ , , , p d n s")[0]).toEqual(['swara', n, true, undefined, 1, 1, '~']);
      }
    });
    test('Diacritics too, but not English', () => {
      const line = (l: string) => swaras('Language: ' + l + '\n' + ADI + ON + 'S: s , , , r , , g');
      expect(line('Diacritics')).toEqual(['sa ; ri , g']);
      expect(line('English')).toEqual(['s , ; r ; g']);
      expect(swaras(ADI + ON + 'S: s , , , r , , g')).toEqual(['s , ; r ; g']); // no Language line is English
      expect(swaras('Language: Kannada\n' + ADI + 'S: s , , , p d n s')).toEqual(['s , , , p d n s']); // nor without StandardizeNotation
    });
    test('the lyrics keep one dot, under the ;', () => {
      expect(lyrics(KN + 'S: s , , , p d n s\nL: sa . . . ma ni pa ga')).toEqual(['ಸ . ಮ ನಿ ಪ ಗ']);
    });
    test('the first comma makes it long; only the rest are paired, from the left', () => {
      const one = (line: string) => swaras('Language: Kannada\nTala: Adi\nDefaultSpeed: 2\nAvartanamsPerLine: 1\n' + ON + 'S: ' + line)[0];
      expect(one('s ,')).toBe('sa');
      expect(one('s , ,')).toBe('sa ,');
      expect(one('s , , ,')).toBe('sa ;');
      expect(one('s , , , ,')).toBe('sa ; ,');
      expect(one('s , , , , ,')).toBe('sa ; ;');
      expect(one('s , , , , , ,')).toBe('sa ; ; ,');
      // the same off the beat, and after other swaras
      expect(one('p r , , , , g , m , , d')).toBe('p ri ; , ga ma , d');
      // a swara typed long is long already
      expect(one('sA ,')).toBe('sa ,');
      expect(one('sA , ,')).toBe('sa ;');
      expect(one('r sA , , , g')).toBe('r sa ; , g');
    });
    test('the dots follow: none under the long swara, one under a ;', () => {
      expect(lyrics(KN + 'S: s , , r g , , ,\nL: sa . . ri ga . . .')).toEqual(['ಸ . ರಿ ಗ .']);
    });
    test('not across an anga, a phrase end, another speed or a syllable', () => {
      expect(swaras(KN + 'S: s r g m p d n s , , , r s n d p')).toEqual(['s r g m p d n s ; , r s n d p']); // s | ; ,
      expect(swaras(KN + 'S: s r g m p d s , , , r s n d p m')).toEqual(['s r g m p d sa ; r s n d p m']); // sA | ;
      expect(swaras(KN + 'S: s r g m p d s , , r s n d p m g')).toEqual(['s r g m p d sa , r s n d p m g']); // sA | ,
      expect(swaras(KN + 'S: s r g m p s , , , r s n d p m g')).toEqual(['s r g m p sa , , r s n d p m g']); // sA , | ,
      expect(swaras(KN + 'S: s- , , , p d n s')).toEqual(['s ; , p d n s']);
      expect(swaras(KN + 'S: ( s r ) , , , p d n s')).toEqual(['s r ; , p d n s']);
      expect(swaras(KN + 'S: s , , , p d n s\nL: a b . . e f g h')).toEqual(['s ; , p d n s']);
      expect(swaras(KN + 'S: s , , p d n s\nL: a . c e f g h')).toEqual(['sa , p d n s']);
    });
    test('a dheerga split by a bar is left split', () => {
      expect(swaras(KN + 'S: s r g m p d n sA s n d p m g r')).toEqual(['s r g m p d n s , s n d p m g r']);
    });
  });
  test('commas with their own syllable, in another speed or after a phrase end are left alone', () => {
    expect(swaras(ADI + ON + 'S: s r , , p d n s\nL: a b . c e f g h')).toEqual(['s r , , p d n s']);
    expect(swaras(ADI + ON + 'S: s r , ( , p ) d n s')).toEqual(['s r , , p d n s']);
    expect(swaras(ADI + ON + 'S: s r ,- , p d n s')).toEqual(['s r , , p d n s']);
    expect(swaras(ADI + ON + 'S: s r ( , , p d ) n s')).toEqual(['s r ; p d n s']);
  });
  test("only an anga's end stops it, not a | typed elsewhere", () => {
    const H = 'Language: Kannada\nTala: Adi2Kalai\nDefaultSpeed: 1\nAvartanamsPerLine: 1\n' + ON;
    // a line of a ciTTEsvaram, with a | after every four matras: the laghu holds sixteen
    expect(swaras(H + "S: mA p d | n s' mA' | g' r' s' r' | , sA' n")).toEqual(['ma p d n s ma g r s ri sa n']);
    expect(swaras(H + 'S: s r g m | p d n s | s n d p | m g r s | , , p')).toEqual(['s r g m p d n s s n d p m g r s ; p']);
    expect(swaras(H + 'S: s r g m | p d n s | s n d p | m g r , | , , p')).toEqual(['s r g m p d n s s n d p m g ri ; p']);
  });
  test('English: s , , , is s , ; wherever it falls', () => {
    const at = (tala: string, line: string) => swaras('Tala: ' + tala + '\nDefaultSpeed: 1\nAvartanamsPerLine: 1\n' + ON + 'S: ' + line);
    expect(at('Adi', 'r s , , , p d n')).toEqual(['r s , ; p d n']);
    // the same in every avartanam, though a cycle is 2½ or 3½ beats
    expect(new Set(at('KhandaCapu', 's r , , , '.repeat(6)))).toEqual(new Set(['s r , ;']));
    expect(new Set(at('KhandaCapu', 's , , , r '.repeat(6)))).toEqual(new Set(['s , ; r']));
    // only an anga's end changes it: Misra Capu's first anga ends after s , ,
    expect(new Set(at('MisraCapu', 's , , , r g m '.repeat(6)))).toEqual(new Set(['s ; , r g m']));
    expect(new Set(at('MisraCapu', 'r g m s , , , '.repeat(6)))).toEqual(new Set(['r g m s , ;']));
    expect(at('Adi', 's , , , , , r')).toEqual(['s , ; ; r']);
  });
  test('beat marks over the swaras stay over their own notes', () => {
    const src = 'Language: Kannada\nTala: Adi,Manual,InlineTalaMarkers\n';
    const under = (d: string) => {
      const r = staffs(src + d + 'S: r s , , , g m p d , , , n')[0].rows[0];
      return r.inline.map((mk) => [mk.kind, mk.t, r.events.find((e) => e.t >= mk.t - 1e-6)?.t]);
    };
    expect(under(ON)).toEqual(under(''));
  });
  test('Tala: Manual: not across a bar as typed', () => {
    expect(swaras('Tala: Manual\n' + ON + 'S: s , , | r , | , g')).toEqual(['s ; r , , g']);
  });
  test('says what it takes, and completes', () => {
    expect(parse(ON + 'S: s').warnings).toEqual([]);
    expect(parse('StandardizeNotation: maybe\nS: s').warnings[0].message).toBe('StandardizeNotation should be On or Off');
    expect(complete('stand')).toEqual({ remove: 5, insert: 'StandardizeNotation: ' });
  });
  test('its old name, JoinCommas, still works everywhere', () => {
    const line = 'S: s , , , p d n s';
    expect(swaras('Language: Kannada\n' + ADI + 'JoinCommas: On\n' + line)).toEqual(['sa ; p d n s']);
    expect(parse('JoinCommas: On\nS: s').warnings).toEqual([]);
    expect(highlight('JoinCommas: On')).not.toContain('hl-bad');
    expect(tipAt('JoinCommas: On', 2)?.name).toBe('StandardizeNotation');
    expect(assistModeFor('JoinCommas: Off')).toEqual({ kind: 'form', name: 'StandardizeNotation', value: 'Off' });
    expect(DIRECTIVES.map((d) => d.name)).not.toContain('JoinCommas'); // but is not offered
  });
});
