/*
 * A raga's place in the melakarta system, for the song details:
 * "Māyāmāḷavagauḷa (15 melakarta)", "Mōhanam (28 Harikāmbhōji janya)".
 * SPDX-License-Identifier: GPL-2.0-only
 */
import { RAGAS, POPULAR } from '../lib/ragaData';
import { ragaKey } from '../lib/ragas';

export interface MelaInfo {
  mela: number;
  melakarta: boolean;
  /** the melakarta's name: as written (with diacritics), and in the transliteration scheme */
  parentName: string;
  parentTyped: string;
}

type Row = { name: string; typed: string; aro: string; ava: string; mela: number; melakarta: boolean; hindustani: boolean; rank: number };
let byTyped: Map<string, Row[]> | null = null;
let byName: Map<string, Row[]> | null = null;
let byTypedPlain: Map<string, Row[]> | null = null;
let byKey: Map<string, Row[]> | null = null;
let melas: Map<number, { name: string; typed: string }> | null = null;

// "Mohana" and "Mohanam", "Kalyani" and "Kalyanam" are the same raga: keys drop a final m
const loose = (k: string) => k.replace(/m$/, '');
// a name as written, without its accents: "Kānaḍa" and "Kanada"; unlike ragaKey it keeps
// double letters and th, so Kannada and Kānaḍa, Kalāvathi and Kalāvati stay apart
const plain = (s: string) => loose(s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z]/g, ''));

function add(map: Map<string, Row[]>, k: string, row: Row) {
  if (!k) return;
  const list = map.get(k) ?? [];
  if (!list.includes(row)) list.push(row);
  map.set(k, list);
}

function build() {
  byTyped = new Map();
  byName = new Map();
  byTypedPlain = new Map();
  byKey = new Map();
  melas = new Map();
  const popular = new Map(POPULAR.map((n, i) => [n, i]));
  for (const [name, typed, aro, ava, mela, kind] of RAGAS) {
    const row: Row = { name, typed, aro, ava, mela, melakarta: kind === 1, hindustani: kind === 2, rank: popular.get(name) ?? 1000 };
    add(byTyped, typed, row);
    add(byName, plain(name), row);
    add(byTypedPlain, plain(typed), row);
    add(byKey, loose(ragaKey(name)), row);
    add(byKey, loose(ragaKey(typed)), row);
    if (kind === 1 && !melas.has(mela)) melas.set(mela, { name, typed });
  }
}

// a name used for more than one raga: the melakarta, then the best known
const best = (rows: Row[] | undefined) =>
  rows?.length ? [...rows].sort((a, b) => Number(b.melakarta) - Number(a.melakarta) || a.rank - b.rank)[0] : null;

/**
 * The raga in the list that this name means: its exact spelling as typed first
 * (kannaDa, srimati), then the name without accents (Kannada, Kalavathi), then the
 * typed spelling without capitals, and only then the loose match that also takes thodi for Todi.
 */
function findRow(ragaName: string): Row | null {
  if (!byKey) build();
  const name = ragaName.trim();
  const k = plain(name);
  return best(byTyped!.get(name)) ?? best(byName!.get(k)) ?? best(byTypedPlain!.get(k)) ?? best(byKey!.get(loose(ragaKey(name))));
}

export interface RagaScale {
  /** the raga's name as written, with diacritics */
  name: string;
  aro: string;
  ava: string;
}

/** The raga's arohana and avarohana from the raga list, or null when it isn't there. */
export function ragaScale(ragaName: string): RagaScale | null {
  const row = findRow(ragaName);
  return row && { name: row.name, aro: row.aro, ava: row.ava };
}

/** The raga's melakarta (or that it is one), or null when it isn't a known Carnatic raga. */
export function melaInfo(ragaName: string): MelaInfo | null {
  const row = findRow(ragaName);
  if (!row || row.hindustani) return null;
  const parent = melas!.get(row.mela);
  if (!parent) return null;
  return { mela: row.mela, melakarta: row.melakarta, parentName: parent.name, parentTyped: parent.typed };
}

/**
 * A name from the raga list written as books print it: a nasal before a consonant
 * and a final m take the anusvara (ಹರಿಕಾಂಭೋಜಿ, not ಹರಿಕಾಮ್ಭೋಜಿ; ಧೀರಶಂಕರಾಭರಣಂ).
 * Tamil, which has no anusvara, still gets the nasal of the next letter.
 */
export const asBooksWrite = (typed: string) =>
  typed.replace(/[nmN](?=(?:k|g|c|j|T|D|t|d|p|b|s|S|h))/g, 'M').replace(/([aeiouAEIOU])m\b/g, '$1M');

/**
 * A raga name written as an English word ("Kalyani", "Mohana", "Sri Ranjani"), in the
 * list's spelling for the transliteration scheme ("kalyANi", "mOhana"), so an Indian
 * script shows ಕಲ್ಯಾಣಿ and not Kಅಲ್ಯನಿ. Null for anything else: a name already in the
 * scheme (lower case, or capitals inside a word like mOhanaM) is printed as typed.
 */
export function listSpelling(ragaName: string): string | null {
  const name = ragaName.trim();
  if (!/^[A-Z][a-z]*(?:[ -][A-Za-z][a-z]*)*$/.test(name)) return null;
  const row = findRow(name);
  if (!row) return null;
  // keep the writer's ending: Mohana stays without its final m, Mohanam keeps it
  let typed = row.typed;
  if (/m$/i.test(name) && !/m$/i.test(typed)) typed += 'm';
  else if (!/m$/i.test(name) && /[aA]m$/.test(typed)) typed = typed.slice(0, -1);
  return asBooksWrite(typed);
}
