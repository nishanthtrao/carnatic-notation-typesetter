/*
 * "Align": pads S and L lines with spaces so every lyric sits under its swara
 * in the input text. Uses the parser's own lyric matching.
 */
import { alignmentMap } from '../engine';

const S_LINE = /^(\s*)(S)\s*:\s*(.*)$/i;
const L_LINE = /^\s*L\s*:/i;
const SMART = /^\s*SmartLyricMode\s*$/i;

/**
 * How many columns a piece of text takes in the editor: letters and the signs on them
 * (ಸಾ, गि) take one, so lyrics in Kannada or Devanagari line up as well as typed ones.
 */
const MARKS = /[\p{M}\u200c\u200d]/gu;
const width = (s: string) => Array.from(s.replace(MARKS, '')).length;

/** Aligns the S line at lines[i] with the L lines under it, in place; returns how many L lines it has. */
function alignGroup(lines: string[], i: number, smart: boolean): number {
  const sm = lines[i].match(S_LINE)!;
  const lIdx: number[] = [];
  for (let j = i + 1; j < lines.length && L_LINE.test(lines[j]); j++) lIdx.push(j);
  const lVals = lIdx.map((j) => lines[j].replace(/^\s*L\s*:\s*/i, ''));
  const a = alignmentMap(sm[3], lVals, smart);
  const widths = a.tokens.map((t, k) => Math.max(width(t), ...a.maps.map((mp) => width(mp[k] || ''))));
  const labelText = a.label !== null ? '"' + a.label + '" ' : '';
  const pad = (s: string, w: number) => s + ' '.repeat(Math.max(0, w - width(s)));
  // the S and L keep the case they were typed in
  lines[i] = (sm[1] + sm[2] + ': ' + labelText + a.tokens.map((t, k) => pad(t, widths[k])).join(' ')).replace(/\s+$/, '');
  lIdx.forEach((j, n) => {
    const mp = a.maps[n];
    const l = lines[j].match(/^\s*(L)/i)![1];
    let out = ' '.repeat(labelText.length) + a.tokens.map((_t, k) => pad(mp[k] || '', widths[k])).join(' ');
    if (mp.length > a.tokens.length) out += ' ' + mp.slice(a.tokens.length).join(' ');
    lines[j] = (sm[1] + l + ': ' + out).replace(/\s+$/, '');
  });
  return lIdx.length;
}

/** The whole song. */
export function alignText(text: string): string {
  const lines = text.split('\n');
  let smart = false;
  for (let i = 0; i < lines.length; i++) {
    if (SMART.test(lines[i])) smart = true;
    if (S_LINE.test(lines[i])) i += alignGroup(lines, i, smart);
  }
  return lines.join('\n');
}

/** An L line with no S line right above it (Align line has nothing to line it up with). */
export function isLoneLyricLine(text: string, line: number): boolean {
  const lines = text.split('\n');
  return L_LINE.test(lines[line] ?? '') && alignLineAt(text, line) === null;
}

/**
 * Just the line the cursor is on: an S line with its L lines, found from any of them.
 * Null when that line is neither an S line nor an L line under one.
 */
export function alignLineAt(text: string, line: number): string | null {
  const lines = text.split('\n');
  let s = line;
  while (s >= 0 && L_LINE.test(lines[s] ?? '')) s--;
  if (s < 0 || !S_LINE.test(lines[s] ?? '')) return null;
  const smart = lines.slice(0, s).some((l) => SMART.test(l));
  alignGroup(lines, s, smart);
  return lines.join('\n');
}

/**
 * Where the cursor goes once spaces have changed: the same line, after the same
 * number of letters (spaces not counted), so it stays on the swara it was on.
 */
export function keepCursor(before: string, after: string, pos: number): number {
  const lineNo = before.slice(0, pos).split('\n').length - 1;
  const lineStart = before.lastIndexOf('\n', pos - 1) + 1;
  const letters = before.slice(lineStart, pos).replace(/\s/g, '').length;
  const lines = after.split('\n');
  let start = 0;
  for (let i = 0; i < lineNo && i < lines.length; i++) start += lines[i].length + 1;
  const line = lines[Math.min(lineNo, lines.length - 1)] ?? '';
  let k = 0;
  let seen = 0;
  while (k < line.length && seen < letters) if (!/\s/.test(line[k++])) seen++;
  // it was after a space (just before a swara): go past the new spaces too
  if (pos > lineStart && /\s/.test(before[pos - 1]) && before[pos - 1] !== '\n') while (k < line.length && line[k] === ' ') k++;
  return start + k;
}

/** The smallest part of the text that changed: replacing [start, end) of before with text gives after. */
export function changedRange(before: string, after: string): { start: number; end: number; text: string } {
  let a = 0;
  while (a < before.length && a < after.length && before[a] === after[a]) a++;
  let b = 0;
  while (b < before.length - a && b < after.length - a && before[before.length - 1 - b] === after[after.length - 1 - b]) b++;
  return { start: a, end: before.length - b, text: after.slice(a, after.length - b) };
}
