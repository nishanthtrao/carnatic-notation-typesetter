/*
 * Syntax colours for the notation text, like a code editor's.
 * Returns HTML (escaped) to draw behind the transparent textarea.
 * SPDX-License-Identifier: GPL-2.0-only
 */
import { SWARA_RE } from '../engine';
import { directiveNamed, DIRECTIVES, type GroupId } from './directives';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const span = (cls: string, s: string) => (s ? '<span class="hl-' + cls + '">' + esc(s) + '</span>' : '');

/** Directive name (lower case) → its Assist group, plus the engine's aliases. */
const GROUP: Record<string, GroupId> = Object.fromEntries(DIRECTIVES.map((d) => [d.name.toLowerCase(), d.group]));
Object.assign(GROUP, { ragam: 'song', arohanam: 'song', avarohanam: 'song', section: 'song', text: 'song', pagesize: 'layout' });

const SCALE = /^(arohana|arohanam|avarohana|avarohanam)$/;
const PAUSE = /^(,|;|__|_|-|=)(-+)?$/;

/** One token of an S: line (or a scale line). */
function swaraToken(tok: string): string {
  if (tok === '(' || tok === ')') return span('speed', tok);
  if (tok === '|' || tok === '||') return span('bar', tok);
  if (PAUSE.test(tok)) return span('pause', tok);
  const m = tok.match(SWARA_RE);
  if (!m) return span('bad', tok);
  const [, note, variant = '', octave = '', gamaka = '', phrase = ''] = m;
  return span('swara', note + variant + octave) + span('gamaka', gamaka) + span('phrase', phrase);
}

/** The value of an S: line: an optional "label" first, then tokens. */
function swaraValue(v: string): string {
  let out = '';
  let rest = v;
  const label = rest.match(/^(\s*)("[^"]*"?)/);
  if (label) {
    out += esc(label[1]) + span('string', label[2]);
    rest = rest.slice(label[0].length);
  }
  // tokens are whitespace-separated, but a gamaka in brackets may hold spaces
  for (const part of rest.match(/\s+|[^\s(]+\([^)]*\)?\S*|\S+/g) || []) out += /^\s/.test(part) ? part : swaraToken(part);
  return out;
}

/** A lyric line: syllables, with the place-holders . _ - dimmed. */
function lyricValue(v: string): string {
  let out = '';
  for (const part of v.match(/\s+|\S+/g) || []) out += /^\s/.test(part) ? part : /^[._-]+$/.test(part) ? span('pause', part) : span('lyric', part);
  return out;
}

/** Any other directive's value: "strings", numbers and #colours, and the words between. */
function plainValue(v: string): string {
  let out = '';
  for (const part of v.match(/"[^"]*"?|#[0-9a-f]{3,8}(?![A-Za-z\d])|-?\d+(?:\.\d+)?(?![A-Za-z])|[,]|[^",\d#]+|./gi) || []) {
    if (part[0] === '"') out += span('string', part);
    else if (/^(-?\d|#.)/.test(part)) out += span('number', part);
    else if (part === ',') out += span('punct', part);
    else out += span('value', part);
  }
  return out;
}

function line(text: string): string {
  const t = text.trim();
  if (!t) return esc(text);
  if (/^(#|%|\/\/)/.test(t)) return span('comment', text);
  const m = text.match(/^(\s*)([A-Za-z][A-Za-z0-9_]*)(\s*)(:?)([\s\S]*)$/);
  if (!m) return span('bad', text);
  const [, lead, name, gap, colon, value] = m;
  const key = name.toLowerCase();
  const head = (cls: string) => esc(lead) + span(cls, name) + esc(gap) + span('colon', colon);
  if (key === 's' && colon) return head('s') + swaraValue(value);
  if (key === 'l' && colon) return head('l') + lyricValue(value);
  const group = GROUP[key] ?? directiveNamed(key)?.group;
  if (!group) return span('bad', text);
  if (SCALE.test(key)) return head('kw-' + group) + swaraValue(value);
  return head('kw-' + group) + plainValue(value);
}

// Lines repeat a lot while typing (only one changes per key), so their colours are kept.
const memo = new Map<string, string>();
function cachedLine(text: string): string {
  let html = memo.get(text);
  if (html === undefined) {
    if (memo.size > 20000) memo.clear();
    html = line(text);
    memo.set(text, html);
  }
  return html;
}

/**
 * The text as highlighted HTML, one string per line. <!-- … --> comments may
 * span lines and sit anywhere; everything else is coloured line by line.
 */
export function highlightLines(text: string): string[] {
  const out: string[] = [''];
  // add text that may hold line breaks; each break starts the next line
  const add = (pieces: string[], wrap: (piece: string, first: boolean) => string) =>
    pieces.forEach((piece, k) => {
      if (k > 0) out.push('');
      out[out.length - 1] += wrap(piece, k === 0);
    });
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('<!--', i);
    const chunk = open < 0 ? text.slice(i) : text.slice(i, open);
    // text right after a comment, on the same line, is the end of that line
    const midLine = i > 0 && text[i - 1] !== '\n';
    add(chunk.split('\n'), (l, first) => (first && midLine ? esc(l) : cachedLine(l)));
    if (open < 0) break;
    const close = text.indexOf('-->', open + 4);
    const end = close < 0 ? text.length : close + 3;
    add(text.slice(open, end).split('\n'), (piece) => span('comment', piece));
    i = end;
  }
  return out;
}

/** The whole text as highlighted HTML. */
export function highlight(text: string): string {
  // a trailing newline needs something after it, or the last line has no height
  return highlightLines(text).join('\n') + '\n';
}
