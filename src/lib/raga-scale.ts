/*
 * The arohana and avarohana that go with a Raga: line, from the raga list.
 * When a Raga line has been typed or changed, its scale is written under it, or
 * put right if the scale there is still the previous raga's. A scale someone
 * typed themselves (or commented out) is never touched.
 * SPDX-License-Identifier: GPL-2.0-only
 */
import { ragaScale, type RagaScale } from '../engine/ragaMela';
import { ragaSpellings, splitRagaNames } from '../engine/ragaNames';

const RAGA = /^\s*ragam?\s*:(.*)$/i;
const NOTES = /^\s*[SL]\s*:/i;
/** 1: the comment mark, 2: up to the value, 3: "av" for the avarohana, 4: the value */
const SCALE = /^(\s*(?:#|%|\/\/)\s*)?((?:\s*)(av)?arohanam?\s*:\s*)(.*)$/i;

/** The scale of a raga by any of its names; null when it isn't in the list. */
export function scaleOf(name: string): RagaScale | null {
  // a note in brackets is not part of the name: "Mohanam (janya)"
  const plain = name.replace(/\(.*?\)/g, ' ').replace(/["“”]/g, '').trim();
  if (!plain) return null;
  return ragaSpellings(plain).map(ragaScale).find(Boolean) ?? null;
}

/** The raga named on a line, or null when the line is not a Raga: line. */
export function ragaOnLine(line: string): string | null {
  const m = line.match(RAGA);
  return m ? splitRagaNames(m[1]).name : null;
}

const tidy = (s: string) => s.trim().replace(/\s+/g, ' ');
/** Is this scale, as typed, the one the list gives for the raga? */
export const isScaleOf = (r: RagaScale | null, aro: string, ava: string) => !!r && tidy(aro) === r.aro && tidy(ava) === r.ava;

export type ScaleEdit =
  | { kind: 'added' | 'changed'; raga: string; start: number; end: number; text: string }
  /** the raga is not in the list, and the scale under it is still the previous raga's */
  | { kind: 'unknown'; raga: string };

/** Where the scale of the raga on line `index` is written: line numbers, or -1. */
function scaleLines(lines: string[], index: number): { aro: number; ava: number; commented: boolean } {
  // below it, up to the notes or the next raga, or just above it
  let aro = -1;
  let ava = -1;
  let commented = false;
  const look = (i: number) => {
    const m = lines[i].match(SCALE);
    if (!m) return false;
    if (m[1]) commented = true;
    else if (m[3]) ava = ava < 0 ? i : ava;
    else aro = aro < 0 ? i : aro;
    return true;
  };
  for (let i = index + 1; i < lines.length && !RAGA.test(lines[i]) && !NOTES.test(lines[i]); i++) look(i);
  if (aro < 0 && ava < 0 && !commented) {
    let i = index - 1;
    while (i >= 0 && SCALE.test(lines[i])) i--;
    if (i < 0 || !RAGA.test(lines[i])) for (let k = i + 1; k < index; k++) look(k); // not an earlier raga's
  }
  return { aro, ava, commented };
}
const hasScale = (text: string, index: number) => {
  const s = scaleLines(text.split('\n'), index);
  return s.aro >= 0 || s.ava >= 0 || s.commented;
};

/**
 * What to do about the scale once line `index` has changed from `before` to what it is now:
 * the edit to make, or null for nothing. `earlier` holds what changed lines said before that,
 * so a scale left from two ragas ago (a misspelt name in between) is still known to be old.
 */
export function scaleEdit(text: string, index: number, before: string, earlier: string[] = []): ScaleEdit | null {
  const lines = text.split('\n');
  const line = lines[index] ?? '';
  const name = ragaOnLine(line);
  if (!name || line === before) return null;
  const raga = scaleOf(name);
  const was = scaleOf(ragaOnLine(before) ?? '');
  if (raga && was && raga.name === was.name) return null; // only spelled differently

  const { aro, ava, commented } = scaleLines(lines, index);
  const offset = (i: number) => lines.slice(0, i).reduce((n, l) => n + l.length + 1, 0);

  if (aro < 0 && ava < 0) {
    if (!raga || commented) return null;
    const at = offset(index) + line.length;
    return { kind: 'added', raga: raga.name, start: at, end: at, text: '\nArohana: ' + raga.aro + '\nAvarohana: ' + raga.ava };
  }
  if (aro < 0 || ava < 0) return null;
  const value = (i: number) => lines[i].match(SCALE)![4];
  const old = [before, ...earlier].some((l) => isScaleOf(scaleOf(ragaOnLine(l) ?? ''), value(aro), value(ava)));
  if (!old) return null; // their own scale
  if (!raga) return { kind: 'unknown', raga: name };
  if (isScaleOf(raga, value(aro), value(ava))) return null;
  const first = Math.min(aro, ava);
  const last = Math.max(aro, ava);
  const block = lines.slice(first, last + 1);
  block[aro - first] = lines[aro].match(SCALE)![2] + raga.aro;
  block[ava - first] = lines[ava].match(SCALE)![2] + raga.ava;
  return { kind: 'changed', raga: raga.name, start: offset(first), end: offset(last) + lines[last].length, text: block.join('\n') };
}

/** Scales written into a scanned song: which raga each is for, and the lines that were added. */
export interface FilledScale {
  raga: string;
  text: string;
}

export interface ScalesFilled {
  text: string;
  filled: FilledScale[];
  /** ragas whose added scale was edited or deleted */
  declined: string[];
  /** ragas without a scale that aren't in the list */
  unknown: string[];
}

/** Take the added scales out again, where they are still as they were added. */
export function withoutScales(text: string, filled: FilledScale[]): string {
  return filled.reduce((t, f) => t.replace(f.text, () => ''), text);
}

/**
 * Give every Raga: line without a scale the one in the raga list, for a scanned page that
 * names only the raga. `before` is what the last call gave, when the text has been corrected
 * since: a changed raga gets its own scale, and a scale that was edited or deleted stays so.
 */
export function fillScales(text: string, before: Pick<ScalesFilled, 'filled' | 'declined'> = { filled: [], declined: [] }): ScalesFilled {
  const { filled } = before;
  const declined = [...new Set([...before.declined, ...filled.filter((f) => !text.includes(f.text)).map((f) => f.raga)])];
  let out = withoutScales(text, filled);
  const added: FilledScale[] = [];
  const unknown: string[] = [];
  // from the last line up, so the lines still to do keep their numbers
  for (let i = out.split('\n').length - 1; i >= 0; i--) {
    const name = ragaOnLine(out.split('\n')[i]);
    if (!name) continue;
    const raga = scaleOf(name);
    if (!raga) {
      if (!hasScale(out, i)) unknown.unshift(name);
      continue;
    }
    if (declined.includes(raga.name)) continue;
    const e = scaleEdit(out, i, '');
    if (e?.kind !== 'added') continue;
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
    added.unshift({ raga: e.raga, text: e.text });
  }
  return { text: out, filled: added, declined, unknown };
}
