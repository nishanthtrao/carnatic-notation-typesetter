/*
 * Carnatic Music Notation Typesetter — input parser
 * SPDX-License-Identifier: GPL-2.0-only
 *
 * Part of an unofficial rebuild of the Carnatic Music Notation Typesetter
 * created by Arun K (sourceforge.net/projects/cmnt, GPLv2). See NOTICE.md.
 *
 * Implements the input format of Carnatic Music Notation Typesetter v1.5
 * Beta (see docs/manual.html), plus a few extensions marked as such there.
 */
import { asBooksWrite, listSpelling, melaInfo } from './ragaMela';
import { ragaSpellings, regionalNames, splitRagaNames } from './ragaNames';
import { formatText, parseHeading, SAFE_COLOR, splitAttrs } from './heading';
import { layoutSegment, type Segment } from './layout';
import { parseMargin, parseMargins } from './page';
import { NATIVE_TALA_WORDS } from './talaNames';
import { GATIS, isTalaError, parseGati, parseTala } from './talas';
import { LANGS, normaliseLang, parseLangSpec, transliterate } from './translit';
import type { Block, JatiName, Lang, LangSpec, MetaBlock, MetaItem, MetaKind, MetaLayout, NotationDoc, NoteEvent, PhraseEnds, Prefs, Tala } from './types';
import { DHIRGHA, PHRASE_GAP } from './types';

/** Spacing: Tight and Wide, as a share of the usual spacing. Wide is the spacing of versions before "Spacing" existed. */
export const SPACING = { tight: 0.7, wide: 1.4 };

// swara + optional variant (extension) + stayi + gamaka + phrase end.
// A dheerga swara is sa ri ga…, S R G…, or (extension) sA rI gA… with the
// long vowel in capitals. Extra hyphens after a phrase end add space (extension).
export const SWARA_RE = /^(sA|rI|gA|mA|pA|dhA|dA|nI|sa|ri|ga|ma|pa|dha|da|ni|[srgmpdn]|[SRGMPDN])([1-3])?(['`]*)(~~|~|\^|\/\/|\/|\\\\|\\|\([^)]*\))?(-+)?$/;
const PAUSE_RE = /^(,|;|__|_|-)(-+)?$/;
const PAUSE_MATRAS: Record<string, number> = { ',': 1, ';': 2, _: 1, __: 2, '-': 1 };
const LYRIC_PAUSE_OK: Record<string, boolean> = { '-': true, '.': true, _: true };

const META_LABELS: Record<string, string> = {
  raga: 'Rāgam', ragam: 'Rāgam', composer: 'Composer', tala: 'Tālam',
  arohana: 'Ārōhaṇam', arohanam: 'Ārōhaṇam', avarohana: 'Avarōhaṇam', avarohanam: 'Avarōhaṇam',
};
const SWARA_META = new Set(['arohana', 'arohanam', 'avarohana', 'avarohanam']);
// The labels as Carnatic books write them in each script: Kannada drops the
// final -m (ರಾಗ, ಆರೋಹಣ), Telugu writes రాగం but ఆరోహణ/అవరోహణ, Tamil spells
// ஆரோகணம் with க, Malayalam keeps -ം, Devanagari uses the plain stems.
// The composer line reads "composition (of)": ರಚನೆ, రచన, രചന, रचना; Tamil
// books write இயற்றியவர் ("composed by"). Not "vāggēyakāra", which only some
// composers were.
const META_NATIVE: Partial<Record<Lang, Record<'raga' | 'aro' | 'ava' | 'composer' | 'tala', string>>> = {
  kannada: { raga: 'ರಾಗ', aro: 'ಆರೋಹಣ', ava: 'ಅವರೋಹಣ', composer: 'ರಚನೆ', tala: 'ತಾಳ' },
  telugu: { raga: 'రాగం', aro: 'ఆరోహణ', ava: 'అవరోహణ', composer: 'రచన', tala: 'తాళం' },
  tamil: { raga: 'ராகம்', aro: 'ஆரோகணம்', ava: 'அவரோகணம்', composer: 'இயற்றியவர்', tala: 'தாளம்' },
  malayalam: { raga: 'രാഗം', aro: 'ആരോഹണം', ava: 'അവരോഹണം', composer: 'രചന', tala: 'താളം' },
  devanagari: { raga: 'राग', aro: 'आरोहण', ava: 'अवरोहण', composer: 'रचना', tala: 'ताल' },
};
/** The words for a melakarta and a janya raga, in each script (roman: as in English writing). */
const MELA_WORDS: Record<string, { melakarta: string; janya: string }> = {
  english: { melakarta: 'melakarta', janya: 'janya' },
  kannada: { melakarta: 'ಮೇಳಕರ್ತ', janya: 'ಜನ್ಯ' },
  telugu: { melakarta: 'మేళకర్త', janya: 'జన్య' },
  tamil: { melakarta: 'மேளகர்த்தா', janya: 'ஜன்யம்' },
  malayalam: { melakarta: 'മേളകർത്താ', janya: 'ജന്യം' },
  devanagari: { melakarta: 'मेलकर्ता', janya: 'जन्य' },
};
/** Short labels for the scale (SongInfo … Short): Ar / Av in roman letters, the long and short a in a script. */
const SCALE_SHORT: Partial<Record<Lang, { aro: string; ava: string }>> = {
  kannada: { aro: 'ಆ', ava: 'ಅ' },
  telugu: { aro: 'ఆ', ava: 'అ' },
  tamil: { aro: 'ஆ', ava: 'அ' },
  malayalam: { aro: 'ആ', ava: 'അ' },
  devanagari: { aro: 'आ', ava: 'अ' },
};
const META_KIND: Record<string, MetaKind> = {
  tala: 'tala', raga: 'raga', ragam: 'raga', arohana: 'aro', arohanam: 'aro', avarohana: 'ava', avarohanam: 'ava', composer: 'composer',
};

/** Tala names as written in the transliteration scheme, for showing them in an Indian script. */
const TALA_WORDS: Record<string, string> = {
  adi: 'Adi', rupaka: 'rUpaka', capu: 'cApu', misra: 'miSra', khanda: 'khaMDa', tisra: 'tiSra', catusra: 'catuSra',
  sankirna: 'saMkIrNa', jati: 'jAti', gati: 'gati', kalai: 'kaLai', dhruva: 'dhruva', matya: 'maThya',
  jhampa: 'jhaMpa', triputa: 'tripuTa', ata: 'aTa', eka: 'Eka', vilamba: 'viLaMba',
};
const DEFAULT_META_LAYOUT: MetaLayout = { composer: 'center', raga: 'center', ragaLines: 'lines', tala: 'center' };

/** Swaras per akshara for a default speed (0–2) and gati. */
/** CSS pixels in each unit a size can be written in */
const PX_PER: Record<string, number> = { px: 1, mm: 96 / 25.4, cm: 96 / 2.54, in: 96 };

export function perAkshara(speed: number, gati: JatiName | null): number {
  const g = (gati && GATIS[gati]) || 4;
  if (gati === 'catusra' || !gati) return Math.pow(2, speed);
  return speed === 0 ? g / 2 : g * Math.pow(2, speed - 1);
}

function parsePrefs(value: string, target: Prefs): Prefs {
  for (const a of splitAttrs(value)) {
    if (/^\d+(\.\d+)?$/.test(a)) target.size = parseFloat(a);
    else if (/^bold$/i.test(a)) target.bold = true;
    else if (/^(normal|regular)$/i.test(a)) target.bold = false;
    else if (/^italic$/i.test(a)) target.italic = true;
    else if (/^(upright|plain|roman)$/i.test(a)) target.italic = false;
    else if (/^underline$/i.test(a)) target.underline = true;
    else if (SAFE_COLOR.test(a)) target.color = a;
  }
  return target;
}

export type SwaraToken = string | { bad: string };

/** Split a raw swara-line token into simpler tokens (lenient tokenizer). */
function expandToken(tok: string, out: SwaraToken[]): void {
  if (!tok) return;
  if (['|', '||', '(', ')', '='].includes(tok) || /^=-+$/.test(tok)) {
    out.push(tok);
    return;
  }
  if (SWARA_RE.test(tok) || PAUSE_RE.test(tok)) {
    out.push(tok);
    return;
  }
  if (/^[,;]{2,}$/.test(tok)) {
    tok.split('').forEach((c) => out.push(c));
    return;
  }
  if (/^\|+$/.test(tok)) {
    out.push(tok.length >= 2 ? '||' : '|');
    return;
  }
  // Extension: joined plain swaras "srgm" = s r g m
  if (/^[srgmpdn]{2,}$/.test(tok)) {
    tok.split('').forEach((c) => out.push(c));
    return;
  }
  if (tok[0] === '(' || tok[0] === '|') {
    out.push(tok[0]);
    expandToken(tok.slice(1), out);
    return;
  }
  const tail = tok.match(/^(.*?)(\)|\|+|[,;]+)$/);
  if (tail && tail[1]) {
    const before = out.length;
    expandToken(tail[1], out);
    if (out.length > before && typeof out[out.length - 1] === 'string') {
      expandToken(tail[2], out);
      return;
    }
    out.length = before;
  }
  out.push({ bad: tok });
}

export function tokenizeSwaraLine(value: string): { label: string | null; tokens: SwaraToken[] } {
  let label: string | null = null;
  let rest = value.trim();
  const lm = rest.match(/^"([^"]*)"\s*/);
  if (lm) {
    label = lm[1];
    rest = rest.slice(lm[0].length);
  }
  const out: SwaraToken[] = [];
  for (const raw of rest.split(/\s+/)) expandToken(raw, out);
  return { label, tokens: out };
}


/** Details of a swara token matched by SWARA_RE. */
export function swaraInfo(m: RegExpMatchArray) {
  const name = m[1];
  const isUpper = /^[SRGMPDN]$/.test(name);
  const letter = name[0].toLowerCase();
  return {
    note: letter,
    long: name.length > 1 || isUpper,
    // sA rI… are shown like sa ri…
    display: isUpper ? DHIRGHA[letter] : name.toLowerCase(),
    variant: m[2] || null,
    octave: (m[3].match(/'/g) || []).length - (m[3].match(/`/g) || []).length,
    gamaka: m[4] || null,
    phraseEnd: !!m[5],
    phraseLen: m[5] ? m[5].length : 0,
  };
}

interface State {
  layout: 'krithi' | 'varnam' | 'gitam';
  fullWidth: boolean;
  compact: boolean;
  spacing: number;
  grouping: boolean;
  standardizeNotation: boolean;
  tala: Tala | null;
  speed: number;
  songSpeed: number;
  explicitSpeed: boolean;
  gati: JatiName;
  songGati: JatiName;
  lang: LangSpec;
  speedMarks: 'above' | 'below';
  phraseEnds: PhraseEnds;
  smartLyric: boolean;
  perRow: number | null;
  metaLayout: MetaLayout;
  swaraPrefs: Prefs;
  lyricPrefs: Prefs;
  headingPrefs: Prefs;
  gamakaPrefs: Prefs;
  labelPrefs: Prefs;
}

interface SwaraLine {
  entries: NoteEvent[];
  lyricCount: number;
}

/** Parse the text input into a document model. Never throws: a failure is reported as a warning. */
export function parse(input: string): NotationDoc {
  try {
    return parseUnsafe(input);
  } catch (e) {
    const doc = parseUnsafe('');
    doc.warnings.push({ line: 1, message: 'This song could not be read (' + (e instanceof Error ? e.message : String(e)) + ')' });
    return doc;
  }
}

function parseUnsafe(input: string): NotationDoc {
  const warnings: NotationDoc['warnings'] = [];
  const warn = (line: number, message: string) => warnings.push({ line, message });
  const setMargins = (parts: string[], line: number) => {
    const r = parseMargins(parts);
    if ('error' in r) warn(line, r.error);
    else doc.page.margins = r.margins;
  };
  const doc: NotationDoc = { title: '', page: { orientation: 'portrait', size: 'A4' }, langFonts: {}, blocks: [], warnings };

  const st: State = {
    layout: 'krithi',
    fullWidth: false,
    compact: false,
    spacing: 1,
    grouping: true,
    standardizeNotation: false,
    tala: null,
    speed: 1,
    songSpeed: 1,
    explicitSpeed: false,
    gati: 'catusra',
    songGati: 'catusra',
    lang: { lang: 'english', opts: {} },
    speedMarks: 'below', // as most books draw them
    phraseEnds: { style: 'hide', space: PHRASE_GAP },
    smartLyric: false,
    perRow: null,
    metaLayout: { ...DEFAULT_META_LAYOUT },
    swaraPrefs: {},
    lyricPrefs: {},
    headingPrefs: {},
    gamakaPrefs: {},
    labelPrefs: {},
  };

  let seg: Segment | null = null;
  // gaps owed by SongBreak, drawn before whatever comes next (not at the very end, or before a page break);
  // each is a size in px, or undefined for the usual gap
  let gaps: (number | undefined)[] = [];
  // SongBreak: 40 in the settings at the top sets the gap for every SongBreak in the document
  let songBreakDefault: number | undefined;
  let lastSwaraLine: SwaraLine | null = null;
  let metaBlock: MetaBlock | null = null;
  // "Tala: Adi,Show": the tala joins the song details, wherever they end up,
  // labelled in the script in use there
  let pendingTala: string | null = null;
  const talaItem = (name: string): MetaItem => {
    const native = META_NATIVE[st.lang.lang];
    // the song details say Rupaka for RupakaCapu, as books do, and Adi or Rupaka in
    // 2 kalai is the slow (vilamba) one: Adi (Vilamba), Rupaka (Vilamba, Tisra Gati)
    name = name.replace(/^Rupaka Capu\b/, 'Rupaka').replace(/^(Adi|Rupaka) \(2 Kalai(?=[,)])/, '$1 (Vilamba');
    const item: MetaItem = { label: native ? native.tala : META_LABELS.tala, kind: 'tala', value: name, lang: st.lang };
    if (st.lang.lang !== 'english') {
      const native = NATIVE_TALA_WORDS[st.lang.lang] || {};
      item.text = name
        .split(/([A-Za-z]+)/)
        .map((w, i) => (i % 2 ? native[w.toLowerCase()] || transliterate(TALA_WORDS[w.toLowerCase()] || w, st.lang) : w))
        .join('');
    }
    return item;
  };

  const applySpeedForLayout = () => {
    if (!st.explicitSpeed) st.speed = st.songSpeed = st.layout === 'gitam' ? 0 : 1;
  };

  const flushGaps = () => {
    for (const size of gaps) doc.blocks.push(size === undefined ? { type: 'space', songBreak: true } : { type: 'space', songBreak: true, size });
    gaps = [];
  };

  const openSeg = (): Segment => {
    if (seg) return seg;
    seg = {
      type: 'staff',
      tala: st.tala,
      layout: st.layout,
      fullWidth: st.fullWidth,
      compact: st.compact,
      spacing: st.spacing,
      grouping: st.grouping,
      standardizeNotation: st.standardizeNotation,
      perRow: st.perRow,
      speedMarks: st.speedMarks,
      phraseEnds: { ...st.phraseEnds },
      prefs: { swara: { ...st.swaraPrefs }, lyric: { ...st.lyricPrefs }, gamaka: { ...st.gamakaPrefs }, label: { ...st.labelPrefs } },
      rows: [],
      line: 0,
      events: [],
      markers: [],
      lineBreaks: [],
      labels: [],
      time: 0,
      groupCounter: 0,
    };
    flushGaps();
    doc.blocks.push(seg);
    metaBlock = null;
    return seg;
  };

  const closeSeg = () => {
    if (!seg) return;
    const s: Segment = seg;
    layoutSegment(s);
    if (!s.rows.length) doc.blocks.splice(doc.blocks.indexOf(s), 1);
    // keep only the StaffBlock fields in the document
    const clean = s as Partial<Segment>;
    delete clean.events;
    delete clean.markers;
    delete clean.lineBreaks;
    delete clean.labels;
    seg = null;
    lastSwaraLine = null;
  };

  const pushBlock = (b: Block) => {
    closeSeg();
    if (b.type !== 'pagebreak') flushGaps();
    gaps = [];
    doc.blocks.push(b);
    if (b.type !== 'meta') metaBlock = null;
  };

  const addMeta = (key: string, val: string) => {
    closeSeg();
    if (!metaBlock) {
      metaBlock = { type: 'meta', items: [], layout: { ...st.metaLayout } };
      doc.blocks.push(metaBlock);
      if (pendingTala) {
        metaBlock.items.push(talaItem(pendingTala));
        pendingTala = null;
      }
    }
    // lang: the script of the label and the name, so LanguageFont reaches the song details too
    // the raga's name for this song's language: a name given on the line ("Kannada nATakuriMji"),
    // else the name this language's tradition uses (nATa for nATTai in Kannada), else as written;
    // in an Indian script a name written as an English word (Kalyani) takes the raga list's
    // spelling (kalyANi), so it isn't read letter by letter as the scheme (Kಅಲ್ಯನಿ)
    let shown = val;
    if (META_KIND[key] === 'raga') {
      const { name, names } = splitRagaNames(val);
      const regional = regionalNames(name);
      val = name;
      shown = names[st.lang.lang] ?? regional?.[st.lang.lang] ?? name;
      if (st.lang.lang !== 'english') shown = listSpelling(shown) ?? shown;
    }
    const item: MetaItem = { label: META_LABELS[key] || key, kind: META_KIND[key], value: val, lang: st.lang };
    if (shown !== val) item.text = shown;
    // In an Indian script the labels are written in that script, and names
    // (raga, composer) are transliterated like headings.
    const native = META_NATIVE[st.lang.lang];
    if (native && META_KIND[key]) item.label = native[META_KIND[key]];
    const kind = META_KIND[key];
    if (kind === 'aro' || kind === 'ava') item.short = (SCALE_SHORT[st.lang.lang] || { aro: 'Ar', ava: 'Av' })[kind];
    if (st.lang.lang !== 'english' && !SWARA_META.has(key)) item.text = transliterate(shown, st.lang);
    // the raga's melakarta: "15 melakarta", "28 Harikāmbhōji janya" (not when the line already says something in brackets)
    if (kind === 'raga' && !/[()]/.test(val)) {
      // any spelling of the raga will do for finding its melakarta
      const m = ragaSpellings(val).map(melaInfo).find(Boolean) ?? null;
      if (m) {
        const words = MELA_WORDS[st.lang.lang] || MELA_WORDS.english;
        // the melakarta by its name in this language's tradition too (calanATa in Kannada)
        const parentTyped = regionalNames(m.parentTyped)?.[st.lang.lang] ?? m.parentTyped;
        const typed = asBooksWrite(parentTyped); // with the anusvara, as books write it (ಹರಿಕಾಂಭೋಜಿ, not ಹರಿಕಾಮ್ಭೋಜಿ)
        const parent = st.lang.lang === 'english' ? m.parentName : transliterate(typed, st.lang);
        item.note = m.melakarta ? m.mela + ' ' + words.melakarta : m.mela + ' ' + parent + ' ' + words.janya;
      }
    }
    if (SWARA_META.has(key)) {
      item.swaras = [];
      for (const t of tokenizeSwaraLine(val).tokens) {
        const m = typeof t === 'string' ? t.match(SWARA_RE) : null;
        if (m) item.swaras.push({ kind: 'swara', t: 0, dur: 0, path: [], lyrics: [], ...swaraInfo(m) });
      }
    }
    metaBlock.items.push(item);
  };

  // ---- read lines, joining "\" continuations ----------------------------
  // Extension: <!-- … --> comments, which may span lines. They are blanked out
  // (newlines kept) so line numbers in warnings stay right.
  let source = String(input || '').replace(/\r\n?/g, '\n');
  let unclosedComment = -1;
  source = source.replace(/<!--[\s\S]*?(-->|$)/g, (m: string, close: string, at: number) => {
    if (!close) unclosedComment = at;
    return m.replace(/[^\n]/g, ' ');
  });
  if (unclosedComment >= 0)
    warn(source.slice(0, unclosedComment).split('\n').length, 'This <!-- comment is never closed with --> so everything after it is ignored');
  const rawLines = source.split('\n');
  const lines: { no: number; text: string }[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    let text = rawLines[i];
    const start = i;
    while (/\\\s*$/.test(text) && i + 1 < rawLines.length) text = text.replace(/\s*$/, '') + '\n' + rawLines[++i];
    lines.push({ no: start + 1, text });
  }

  // ---- S: -----------------------------------------------------------------
  const handleSwaras = (value: string, no: number) => {
    const s = openSeg();
    if (!s.line) s.line = no;
    const { label, tokens } = tokenizeSwaraLine(value);
    const sline: SwaraLine = { entries: [], lyricCount: 0 };
    if (label !== null) s.labels.push({ t: s.time, text: label });
    const per = () => perAkshara(st.speed, st.gati);
    const pathStack: number[] = [];
    for (const tok of tokens) {
      if (typeof tok === 'object') {
        warn(no, 'Ignored "' + tok.bad + '" — not a swara, pause, ( ) or tala marker');
        continue;
      }
      if (tok === '|' || tok === '||') {
        if (!s.tala || s.tala.manual === 2) s.markers.push({ t: s.time, kind: tok });
        continue;
      }
      if (tok === '(') {
        pathStack.push(++s.groupCounter);
        continue;
      }
      if (tok === ')') {
        if (!pathStack.length) warn(no, 'Unmatched ")"');
        else pathStack.pop();
        continue;
      }
      const factor = Math.pow(0.5, pathStack.length);
      let ev: NoteEvent;
      const sm = tok.match(SWARA_RE);
      if (sm) {
        const info = swaraInfo(sm);
        ev = { kind: 'swara', t: 0, dur: ((info.long ? 2 : 1) * factor) / per(), path: [], lyrics: [], lang: st.lang, ...info };
      } else if (/^=-*$/.test(tok)) {
        ev = { kind: 'same', t: 0, dur: 1, path: [], lyrics: [], phraseEnd: tok.length > 1, phraseLen: tok.length - 1 };
      } else {
        const pm = tok.match(PAUSE_RE)!;
        const p = pm[1];
        ev = {
          kind: p === ',' || p === ';' ? 'karvai' : p === '-' ? 'dash' : 'empty',
          text: p,
          t: 0,
          dur: (PAUSE_MATRAS[p] * factor) / per(),
          path: [],
          lyrics: [],
          phraseEnd: !!pm[2],
          phraseLen: pm[2] ? pm[2].length : 0,
        };
      }
      ev.t = s.time;
      ev.line = no;
      ev.path = pathStack.slice();
      s.time += ev.dur;
      s.events.push(ev);
      sline.entries.push(ev);
    }
    if (pathStack.length) warn(no, 'Missing ")" — speed change not closed on this line');
    lastSwaraLine = sline;
  };

  // ---- L: -----------------------------------------------------------------
  const handleLyrics = (value: string, no: number) => {
    if (!lastSwaraLine || !seg) {
      warn(no, 'Lyric line without a swara (S:) line before it');
      return;
    }
    const sl: SwaraLine = lastSwaraLine;
    const idx = sl.lyricCount++;
    const tokens = value.split(/\s+/).filter(Boolean);
    const isPause = (ev: NoteEvent) => ev.kind === 'karvai' || ev.kind === 'dash' || ev.kind === 'empty';
    const isSyllable = (tok: string) => !['_', '.', '-', '?', ','].includes(tok);
    const render = (at: number) => {
      const tok = tokens[at];
      if (tok === '_') return '';
      if (!isSyllable(tok)) return tok;
      // the next syllable, past pauses, decides a Tamil nasal at the end of this one
      const after = tokens.slice(at + 1).find(isSyllable);
      return transliterate(tok, st.lang, { lyric: true, after });
    };
    if (!st.smartLyric) {
      if (tokens.length !== sl.entries.length) {
        warn(no, 'Lyric line has ' + tokens.length + ' entries but its swara line has ' + sl.entries.length +
          ' (one lyric is needed for every swara and pause; use _ for an empty one, or add SmartLyricMode)');
      }
      sl.entries.forEach((ev, i) => {
        if (i < tokens.length) ev.lyrics[idx] = { text: render(i), lang: st.lang.lang };
      });
      return;
    }
    let k = 0;
    for (const ev of sl.entries) {
      if (isPause(ev)) {
        if (k < tokens.length && LYRIC_PAUSE_OK[tokens[k]]) ev.lyrics[idx] = { text: render(k++), lang: st.lang.lang };
        continue;
      }
      if (k < tokens.length) ev.lyrics[idx] = { text: render(k++), lang: st.lang.lang };
      else ev.lyrics[idx] = { text: '?', lang: 'english', missing: true };
    }
    if (k < tokens.length) warn(no, 'Lyric line has ' + (tokens.length - k) + ' more entries than its swara line can take');
    if (sl.entries.some((ev) => ev.lyrics[idx] && ev.lyrics[idx]!.missing)) warn(no, 'Some swaras have no lyric (shown as ?)');
  };

  for (const { no, text } of lines) {
    // a line the engine cannot handle is reported on that line and skipped,
    // so one bad line never stops the rest of the song from showing
    try {
      const line = text.trim();
      if (!line) continue; // blank lines are ignored, as in v1.5
      if (/^(#|%|\/\/)/.test(line)) continue;

      const m = line.match(/^([A-Za-z][A-Za-z0-9_]*)\s*(?::\s*([\s\S]*))?$/);
      if (!m) {
        warn(no, 'Not a directive — expected something like "S: s r g m" or "L: …"');
        continue;
      }
      const name = m[1].toLowerCase();
      const hasColon = m[2] !== undefined;
      const value = (m[2] || '').trim();

      switch (name) {
        case 's':
          handleSwaras(value, no);
          break;
        case 'l':
          handleLyrics(value, no);
          break;
        case 'heading':
        case 'section':
        case 'text': {
          // Section: a heading for a part of the song (pallavi, caraNam…): bold and on the left
          // unless told otherwise, with a little more space above. Otherwise the same as Heading.
          // Text: a plain line (a note); the same options, but HeadingPrefs leave it alone.
          const h = parseHeading(value);
          const section = name === 'section';
          const plain = name === 'text';
          if (h.text === '') {
            if (name === 'heading') pushBlock({ type: 'space' });
            break;
          }
          const lang = h.lang || (st.lang.lang !== 'english' ? st.lang : null);
          pushBlock({
            type: 'heading',
            html: formatText(h.text, lang),
            size: h.size || (plain ? null : st.headingPrefs.size) || null,
            color: h.color || (plain ? null : st.headingPrefs.color) || null,
            bold: h.bold || section,
            italic: h.italic,
            underline: h.underline,
            align: h.align || 'left',
            font: h.font,
            lang: (lang && lang.lang) || 'english',
            ...(section ? { section: true } : {}),
          });
          break;
        }
        case 'title':
          doc.title = value.replace(/^"([\s\S]*)"$/, '$1');
          break;
        case 'tala': {
          closeSeg();
          const t = parseTala(value);
          if (isTalaError(t)) {
            warn(no, t.error + ' — using Manual (no tala tracking)');
            st.tala = parseTala('Manual') as Tala;
          } else st.tala = t;
          st.gati = st.songGati = st.tala.gati || 'catusra';
          if (/(^|,)\s*show\s*(,|$)/i.test(value) && !isTalaError(t) && t.manual !== 2) {
            const open = metaBlock as MetaBlock | null;
            if (open) {
              open.items = open.items.filter((x) => x.kind !== 'tala');
              open.items.push(talaItem(t.name));
            } else pendingTala = t.name;
          }
          break;
        }
        case 'layout': {
          closeSeg();
          const v = value.split(',')[0].trim().toLowerCase();
          st.fullWidth = /,\s*fullwidth/i.test(value);
          st.compact = /,\s*compact/i.test(value);
          if (['gitam', 'geetam', 'githam', 'geetham'].includes(v)) st.layout = 'gitam';
          else if (v === 'varnam') st.layout = 'varnam';
          else if (['kriti', 'krithi', 'krti'].includes(v)) st.layout = 'krithi';
          else warn(no, 'Layout should be gitam, varnam or krithi');
          applySpeedForLayout();
          break;
        }
        case 'spacing': {
          // Tight, Normal, Wide, or a percentage of the usual spacing
          const v = value.trim().toLowerCase().replace(/%$/, '');
          const named: Record<string, number> = { tight: SPACING.tight, compact: SPACING.tight, normal: 1, wide: SPACING.wide, loose: SPACING.wide };
          const n = v in named ? named[v] : /^\d+(\.\d+)?$/.test(v) ? parseFloat(v) / 100 : NaN;
          if (!(n >= 0.4 && n <= 2.5)) warn(no, 'Spacing should be Tight, Normal or Wide, or a percentage from 40 to 250');
          else {
            st.spacing = n;
            const open = seg as Segment | null;
            if (open && !open.events.length) open.spacing = n;
            else closeSeg();
          }
          break;
        }
        case 'grouping': {
          // the gaps that set the beats (capu talas) or aksharas (gitam, varnam) apart
          const v = value.trim().toLowerCase();
          if (!/^(on|off|yes|no|show|hide)$/.test(v)) warn(no, 'Grouping should be On or Off');
          else {
            st.grouping = /^(on|yes|show)$/.test(v);
            const open = seg as Segment | null;
            if (open && !open.events.length) open.grouping = st.grouping;
            else closeSeg();
          }
          break;
        }
        case 'standardizenotation':
        case 'joincommas': { // its first name
          // a swara and the commas after it are drawn the shorter way (see standardizeNotation in layout.ts)
          const v = value.trim().toLowerCase();
          if (!/^(on|off|yes|no)$/.test(v)) warn(no, 'StandardizeNotation should be On or Off');
          else {
            st.standardizeNotation = /^(on|yes)$/.test(v);
            const open = seg as Segment | null;
            if (open && !open.events.length) open.standardizeNotation = st.standardizeNotation;
            else closeSeg();
          }
          break;
        }
        case 'defaultspeed': {
          const v = parseInt(value, 10);
          if (![0, 1, 2].includes(v)) warn(no, 'DefaultSpeed must be 0, 1 or 2');
          else {
            st.speed = st.songSpeed = v;
            st.explicitSpeed = true;
          }
          break;
        }
        case 'gati': {
          const g = parseGati(value);
          if (!g) {
            warn(no, 'Gati should be tisra, catusra, khanda, misra or sankirna');
            break;
          }
          if (g === st.songGati) st.speed = st.songSpeed;
          else if (st.gati === 'catusra' && g !== 'catusra' && st.speed === 2) st.speed = 1;
          else if (st.gati !== 'catusra' && g === 'catusra' && st.speed === 1) st.speed = 2;
          st.gati = g;
          break;
        }
        case 'speedmarks': {
          const v = value.toLowerCase();
          if (v === 'above' || v === 'below') {
            st.speedMarks = v;
            const open = seg as Segment | null;
            if (open && !open.events.length) open.speedMarks = v;
            else closeSeg();
          } else warn(no, 'SpeedMarks must be above or below');
          break;
        }
        case 'phraseends': {
          const parts = value.split(',').map((x) => x.trim());
          const style = (parts[0] || '').toLowerCase() as PhraseEnds['style'];
          if (!['hide', 'show', 'handle', 'handlethick'].includes(style)) {
            warn(no, 'PhraseEnds style must be Hide, Show, Handle or HandleThick');
            break;
          }
          let space = PHRASE_GAP;
          let custom = false;
          if (parts[1]) {
            const sm = parts[1].match(/^(\d+(?:\.\d+)?)\s*(in|px)?$/i);
            if (sm) {
              space = parseFloat(sm[1]) * (sm[2] && sm[2].toLowerCase() === 'in' ? 96 : 1);
              custom = true;
            } else warn(no, 'PhraseEnds spacing should be a number of pixels or e.g. 0.15in');
          }
          st.phraseEnds = { style, space, custom };
          closeSeg();
          break;
        }
        case 'smartlyricmode':
          st.smartLyric = true;
          break;
        case 'language': {
          const spec = parseLangSpec(value);
          if (!spec) warn(no, 'Unknown language "' + value + '" — use English, Diacritics, Sanskrit, Telugu, Tamil, Kannada or Malayalam');
          else st.lang = spec;
          break;
        }
        case 'languagefont': {
          // LanguageFont: <language|All>,<Serif|Sans|Rounded|Fixed|installed font name>
          const parts = splitAttrs(value);
          const all = /^all$/i.test((parts[0] || '').trim());
          const lang = all ? null : normaliseLang(parts[0]);
          if ((!all && !lang) || !parts[1]) warn(no, 'LanguageFont should look like "LanguageFont: Tamil,Rounded" (styles: Serif, Sans, Rounded, Handwritten; or an installed font name)');
          else if (all) for (const l of Object.keys(LANGS) as Lang[]) doc.langFonts[l] = parts.slice(1).join(',');
          else doc.langFonts[lang!] = parts.slice(1).join(',');
          break;
        }
        case 'swaraprefs':
        case 'lyricprefs':
        case 'gamakaprefs':
        case 'labelprefs': {
          const key = name === 'swaraprefs' ? 'swara' : name === 'lyricprefs' ? 'lyric' : name === 'labelprefs' ? 'label' : 'gamaka';
          const target = { swara: st.swaraPrefs, lyric: st.lyricPrefs, gamaka: st.gamakaPrefs, label: st.labelPrefs }[key];
          // a LabelPrefs line says everything about the numbers: bold, italic and underline are off unless written
          if (key === 'label') {
            for (const k of Object.keys(target) as (keyof Prefs)[]) delete target[k];
            Object.assign(target, { bold: false, italic: false, underline: false });
          }
          parsePrefs(value, target);
          const open = seg as Segment | null;
          if (open && !open.events.length) open.prefs[key] = { ...target };
          break;
        }
        case 'headingprefs':
          parsePrefs(value, st.headingPrefs);
          break;
        case 'lyricgap': {
          // extra space between swaras and sahitya, the same all through the document
          const m = value.trim().match(/^(-?\d+(?:\.\d+)?)\s*(px|mm|cm|in)?$/i);
          const px = m ? parseFloat(m[1]) * (PX_PER[(m[2] || 'px').toLowerCase()] ?? 1) : NaN;
          if (!(px >= -8 && px <= 60)) warn(no, 'LyricGap takes the extra space in pixels, from -8 to 60, e.g. LyricGap: 6');
          else {
            if (doc.lyricGap !== undefined && doc.lyricGap !== px) warn(no, 'LyricGap is for the whole document, so only the last one counts; put one near the top');
            doc.lyricGap = px;
          }
          break;
        }
        case 'songbreak': {
          // ends the line, starts the tala afresh, and leaves a blank line before what follows,
          // a heading included; each further SongBreak adds another. Nothing before the first content.
          // SongBreak: 40 sets the gap in px (or 10mm, 0.5in); without a number it is the usual 24px (.cm-space.cm-break).
          // Written in the settings at the top, before anything is drawn, it is the document's own usual gap;
          // anywhere else a size is for that break alone.
          let size: number | undefined;
          if (value.trim()) {
            const m = value.trim().match(/^(\d+(?:\.\d+)?)\s*(px|mm|cm|in)?$/i);
            if (m) size = parseFloat(m[1]) * (PX_PER[(m[2] || 'px').toLowerCase()] ?? 1);
            else warn(no, 'SongBreak takes the size of the gap, e.g. SongBreak: 40 (pixels) or SongBreak: 10mm');
          }
          if (doc.blocks.length) gaps.push(size ?? songBreakDefault);
          else if (size !== undefined) songBreakDefault = size;
          closeSeg();
          break;
        }
        case 'linebreak': {
          // a new line here; the tala keeps counting (Tala: Manual has no count, so it starts afresh)
          const open = seg as Segment | null;
          if (open && open.tala && open.tala.manual === 2) closeSeg();
          else if (open && open.events.length) open.lineBreaks.push(open.time);
          break;
        }
        case 'pagebreak':
          pushBlock({ type: 'pagebreak' });
          break;
        case 'orientation': {
          const v = value.toLowerCase();
          if (v.startsWith('land')) doc.page.orientation = 'landscape';
          else if (v.startsWith('port')) doc.page.orientation = 'portrait';
          else warn(no, 'Orientation should be Portrait or Landscape');
          // then the margins: left, top, right, bottom ("Orientation: Landscape,0.5in" is every side)
          const parts = value.split(',').slice(1);
          if (parts.some((p) => p.trim())) setMargins(parts, no);
          break;
        }
        case 'margin': {
          // Margin: was a separate line for a while; it now belongs to Orientation
          const m = parseMargin(value);
          if (m && m.mm <= 60) doc.page.margins = { left: m.css, top: m.css, right: m.css, bottom: m.css };
          warn(no, 'Margin: is now part of Orientation: write Orientation: ' + (doc.page.orientation === 'landscape' ? 'Landscape' : 'Portrait') + ',' + (m ? m.css : '15mm') + ' instead');
          break;
        }
        // ---- extensions (not in v1.5) ----------------------------------------
        case 'pagesize': {
          const v = value.trim().toUpperCase();
          if (['A3', 'A4', 'A5', 'LETTER', 'LEGAL'].includes(v)) doc.page.size = v.length > 2 ? v.toLowerCase() : v;
          else warn(no, 'PageSize should be A4, A5, A3, Letter or Legal');
          break;
        }
        case 'avartanamsperline': {
          // how many avartanams go on a line; Default goes back to the tala's own number
          const v = /^\s*\d+\s*$/.test(value) ? parseInt(value, 10) : NaN;
          if (v >= 1 && v <= 8) {
            closeSeg();
            st.perRow = v;
          } else if (/^\s*(default|auto)\s*$/i.test(value)) {
            closeSeg();
            st.perRow = null;
          } else warn(no, 'AvartanamsPerLine should be a number from 1 to 8, or Default');
          break;
        }
        case 'songinfo': {
          // SongInfo: Composer Right, Raga Left TwoLines, Tala Right — each part names a group, then where it goes
          const next: MetaLayout = { ...st.metaLayout };
          let bad = !value.trim();
          for (const part of value.split(',')) {
            const words = part.trim().toLowerCase().split(/\s+/).filter(Boolean);
            if (!words.length) continue;
            // Size 11: the size of the song details, like a Heading's size; Size Default goes back to the usual
            if (words[0] === 'size') {
              const n = words.length === 2 ? Number(words[1].replace(/pt$/, '')) : NaN;
              if (words[1] === 'default' || words[1] === 'auto') delete next.size;
              else if (n >= 6 && n <= 40) next.size = n;
              else warn(no, 'SongInfo Size should be a number of points from 6 to 40, e.g. Size 11');
              continue;
            }
            // Short (on its own or with the raga): Ar / Av for the scale's labels; Long goes back
            if (words.length === 1 && (words[0] === 'short' || words[0] === 'long')) {
              next.short = words[0] === 'short';
              continue;
            }
            const group = /^r[aā]gam?$/.test(words[0]) ? 'raga' : /^composer$/.test(words[0]) ? 'composer' : /^t[aā][lḷ]am?$/.test(words[0]) ? 'tala' : null;
            if (!group || words.length < 2) {
              bad = true;
              continue;
            }
            for (const w of words.slice(1)) {
              if (w === 'left' || w === 'right' || w === 'center' || w === 'centre') next[group] = w === 'centre' ? 'center' : w;
              else if (group === 'raga' && w === 'lines') next.ragaLines = 'lines';
              else if (group === 'raga' && w === 'twolines') next.ragaLines = 'two';
              else if (group === 'raga' && w === 'oneline') next.ragaLines = 'one';
              else if (group === 'raga' && (w === 'short' || w === 'long')) next.short = w === 'short';
              else if (group === 'raga' && (w === 'mela' || w === 'nomela')) next.mela = w === 'mela';
              else bad = true;
            }
          }
          if (bad) warn(no, 'SongInfo should look like "SongInfo: Composer Right, Raga Left TwoLines, Tala Right" (Left, Center or Right; for the raga also Lines, TwoLines or OneLine, Short for Ar / Av, and NoMela to leave out the melakarta; and Size 11 for the text size)');
          st.metaLayout = next;
          const open = metaBlock as MetaBlock | null;
          if (open) open.layout = { ...next };
          break;
        }
        case 'raga':
        case 'ragam':
        case 'composer':
        case 'arohana':
        case 'arohanam':
        case 'avarohana':
        case 'avarohanam':
          addMeta(name, value);
          break;
        default:
          warn(no, hasColon ? 'Unknown directive "' + m[1] + ':" — ignored' : 'Unknown directive "' + m[1] + '"');
      }
    } catch (e) {
      warn(no, 'This line could not be read and was skipped (' + (e instanceof Error ? e.message : String(e)) + ')');
    }
  }
  closeSeg();
  if (pendingTala) {
    const first = doc.blocks.find((b): b is MetaBlock => b.type === 'meta');
    if (first) first.items.push(talaItem(pendingTala));
    else {
      // no other details: put the tala under the song's title (the first heading)
      const at = doc.blocks.findIndex((b) => b.type === 'heading');
      doc.blocks.splice(at + 1, 0, { type: 'meta', items: [talaItem(pendingTala)], layout: { ...st.metaLayout } });
    }
  }
  return doc;
}

/**
 * For the "Align" command: which lyric token belongs to which swara token
 * of an S line, so the input can be padded into columns.
 */
export function alignmentMap(sValue: string, lValues: string[], smart: boolean) {
  const { label, tokens } = tokenizeSwaraLine(sValue);
  const entryIdx: number[] = [];
  tokens.forEach((t, i) => {
    if (typeof t === 'string' && !['|', '||', '(', ')'].includes(t)) entryIdx.push(i);
  });
  const isPause = (t: SwaraToken) => typeof t === 'string' && PAUSE_RE.test(t);
  const maps = lValues.map((lv) => {
    const lt = lv.split(/\s+/).filter(Boolean);
    const map: (string | null)[] = new Array(tokens.length).fill(null);
    if (!smart) {
      entryIdx.forEach((ti, k) => (map[ti] = k < lt.length ? lt[k] : null));
      // more lyrics than swaras: keep the rest at the end rather than lose them
      if (lt.length > entryIdx.length) map.push(lt.slice(entryIdx.length).join(' '));
    } else {
      let k = 0;
      for (const ti of entryIdx) {
        if (isPause(tokens[ti])) {
          if (k < lt.length && LYRIC_PAUSE_OK[lt[k]]) map[ti] = lt[k++];
        } else if (k < lt.length) map[ti] = lt[k++];
      }
      if (k < lt.length) map.push(lt.slice(k).join(' '));
    }
    return map;
  });
  return { label, tokens: tokens.map((t) => (typeof t === 'string' ? t : t.bad)), maps };
}
