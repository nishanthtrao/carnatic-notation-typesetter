/*
 * A raga's name as each tradition says it. Some ragas are called differently
 * in Tamil than in Telugu and Kannada (nATTai and nATa, nATTaikuriMji and
 * nATakuriMji); the song details show the name for the song's Language.
 * A Raga line can also give its own names: "Raga: nATTaikuriMji, Kannada nATakuriMji".
 * SPDX-License-Identifier: GPL-2.0-only
 */
import type { Lang } from './types';
import { ragaKey } from '../lib/ragas';

type Names = Partial<Record<Lang, string>>;
/** names: as each tradition writes it; also: other spellings that mean the same raga (the raga list's among them) */
type Regional = { names: Names; also?: string[] };

/** Ragas whose name differs between traditions, in the transliteration scheme. */
const REGIONAL: Regional[] = [
  { names: { tamil: 'nATTai', telugu: 'nATa', kannada: 'nATa' } },
  // Tamil writes நாட்டைக்குறிஞ்சி (a doubled k, the hard ṟ, and ச)
  { names: { tamil: 'nATTaikku_riMci', telugu: 'nATakuraMji', kannada: 'nATakuriMji' }, also: ['nATTaikuriMji', 'nATTai kuriMji', 'nATTakuriMji'] },
  { names: { tamil: 'calanATTai', telugu: 'calanATa', kannada: 'calanATa' } },
  { names: { tamil: 'gaMbhIranATTai', telugu: 'gaMbhIranATa', kannada: 'gaMbhIranATa' } },
];

const loose = (s: string) => ragaKey(s).replace(/m$/, '');
let index: Map<string, Regional> | null = null;
const find = (name: string) => {
  if (!index) {
    index = new Map();
    for (const g of REGIONAL) for (const n of [...Object.values(g.names), ...(g.also ?? [])]) index.set(loose(n!), g);
  }
  return index.get(loose(name)) ?? null;
};

/** The names of this raga in each tradition, when they differ (null when they don't). */
export function regionalNames(name: string): Names | null {
  return find(name)?.names ?? null;
}

/** Every spelling of this raga that the tables know, for looking it up in the raga list. */
export function ragaSpellings(name: string): string[] {
  const g = find(name);
  return g ? [name, ...Object.values(g.names).map(String), ...(g.also ?? [])] : [name];
}

/** The words that name a language on a Raga line: "Kannada nATakuriMji". */
export const NAME_LANG: Record<string, Lang> = {
  english: 'english',
  roman: 'english',
  kannada: 'kannada',
  telugu: 'telugu',
  tamil: 'tamil',
  malayalam: 'malayalam',
  sanskrit: 'devanagari',
  devanagari: 'devanagari',
  hindi: 'devanagari',
};

/**
 * Split a Raga line's value into the raga's name and the names given for other
 * languages. Parts that don't start with a language word stay part of the name,
 * so a line that already had a comma reads as before.
 */
export function splitRagaNames(value: string): { name: string; names: Names } {
  const parts = value.split(',');
  const keep: string[] = [parts[0]];
  const names: Names = {};
  for (const part of parts.slice(1)) {
    const m = part.trim().match(/^(\S+)\s+(.+)$/);
    const lang = m && NAME_LANG[m[1].toLowerCase()];
    if (lang) names[lang] = m![2].trim();
    else keep.push(part);
  }
  return { name: keep.join(',').trim(), names };
}
