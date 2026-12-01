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

type Row = { mela: number; melakarta: boolean; hindustani: boolean; rank: number };
let byKey: Map<string, Row[]> | null = null;
let melas: Map<number, { name: string; typed: string }> | null = null;

// "Mohana" and "Mohanam", "Kalyani" and "Kalyanam" are the same raga: keys drop a final m
const loose = (k: string) => k.replace(/m$/, '');

function build() {
  byKey = new Map();
  melas = new Map();
  const popular = new Map(POPULAR.map((n, i) => [n, i]));
  for (const [name, typed, , , mela, kind] of RAGAS) {
    const row: Row = { mela, melakarta: kind === 1, hindustani: kind === 2, rank: popular.get(name) ?? 1000 };
    for (const k of new Set([loose(ragaKey(name)), loose(ragaKey(typed))])) {
      if (!k) continue;
      const list = byKey.get(k) ?? [];
      list.push(row);
      byKey.set(k, list);
    }
    if (kind === 1 && !melas.has(mela)) melas.set(mela, { name, typed });
  }
}

/** The raga's melakarta (or that it is one), or null when it isn't a known Carnatic raga. */
export function melaInfo(ragaName: string): MelaInfo | null {
  if (!byKey) build();
  const k = loose(ragaKey(ragaName));
  const found = (k && byKey!.get(k)) || [];
  // a name used for more than one raga: the melakarta, then the best known
  const best = [...found].sort((a, b) => Number(b.melakarta) - Number(a.melakarta) || a.rank - b.rank)[0];
  if (!best || best.hindustani) return null;
  const parent = melas!.get(best.mela);
  if (!parent) return null;
  return { mela: best.mela, melakarta: best.melakarta, parentName: parent.name, parentTyped: parent.typed };
}
