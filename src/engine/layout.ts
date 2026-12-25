/*
 * Carnatic Music Notation Typesetter — row layout
 * SPDX-License-Identifier: GPL-2.0-only
 *
 * Part of an unofficial rebuild of the Carnatic Music Notation Typesetter
 * created by Arun K (sourceforge.net/projects/cmnt, GPLv2). See NOTICE.md.
 *
 * Splits the event stream of a staff segment into rows (one avartanam per
 * row in the automatic layouts, LineBreak/soft-wrap in manual modes), places
 * tala markers and gaps, works out speed lines and the alignment intervals
 * that render.ts lines up across rows.
 */
import type { Gap, InlineMark, Interval, Marker, NoteEvent, Row, SpeedGroup, StaffBlock } from './types';
import { DHIRGHA } from './types';

export const EPS = 1e-6;

/** A staff while it is being built by the parser. */
export interface Segment extends StaffBlock {
  events: NoteEvent[];
  markers: Marker[];
  lineBreaks: number[];
  labels: { t: number; text: string }[];
  time: number;
  groupCounter: number;
}

const uniqSorted = (xs: number[]) => Array.from(new Set(xs.map((b) => +b.toFixed(6)))).sort((a, b) => a - b);

function rowBounds(seg: Segment): number[] {
  const tala = seg.tala && seg.tala.segments ? seg.tala : null;
  const manual = seg.tala ? seg.tala.manual : 0;
  const total = seg.time;
  let bounds = [0];
  if (tala && tala.segments && !manual && tala.beats > 0) {
    const A = tala.beats;
    const perRow = seg.perRow || tala.perRow;
    if (tala.rowsPerAvarta === 2) {
      // split the avartanam at the anga boundary nearest its middle
      let acc = 0;
      let split = A / 2;
      let best = Infinity;
      for (const sgm of tala.segments) {
        acc += sgm;
        if (acc < A && Math.abs(acc - A / 2) < best) {
          best = Math.abs(acc - A / 2);
          split = acc;
        }
      }
      for (let a = 0; a * A < total - EPS; a++) bounds.push(a * A + split, (a + 1) * A);
      for (const t of seg.lineBreaks) if (t > EPS && t < total - EPS) bounds.push(t);
    } else {
      // A LineBreak starts a new line wherever it is written; the tala keeps counting.
      // After it, the next line runs to the end of that avartanam (if the break was in
      // the middle of one), and from there lines hold AvartanamsPerLine cycles again.
      const step = A * perRow;
      const starts = [0, ...seg.lineBreaks.filter((t) => t > EPS && t < total - EPS)];
      starts.forEach((b, i) => {
        const end = i + 1 < starts.length ? starts[i + 1] : total;
        if (b > 0) bounds.push(b);
        const cycle = Math.ceil((b - EPS) / A) * A; // the next avartanam boundary at or after the break
        let t = cycle > b + EPS ? cycle : b + step;
        for (; t < end - EPS; t += step) bounds.push(t);
        if (i + 1 === starts.length) bounds.push(t); // the last line is drawn to its full width
      });
    }
    bounds = uniqSorted(bounds);
    if (bounds.length < 2) bounds.push(A * perRow);
    return bounds;
  }
  // manual modes: explicit LineBreaks, plus soft wrapping of long lines
  const breaks = seg.lineBreaks.filter((t) => t > EPS && t < total - EPS);
  const maxLen = tala ? Math.max(tala.beats * 1.75, 6) : 16;
  let start = 0;
  for (const end of breaks.concat([total])) {
    while (end - start > maxLen + EPS) {
      // prefer to wrap after a phrase end, pause or marker
      let cut: number | null = null;
      for (const ev of seg.events) {
        const e = ev.t + ev.dur;
        if (e > start + EPS && e <= start + maxLen + EPS && (ev.phraseEnd || ev.kind !== 'swara')) cut = e;
      }
      if (!cut || cut - start < maxLen * 0.4) {
        cut = start + maxLen;
        for (const ev of seg.events) if (ev.t > start + EPS && ev.t <= start + maxLen + EPS) cut = ev.t;
      }
      bounds.push(cut);
      start = cut;
    }
    if (end < total - EPS) bounds.push(end);
    start = end;
  }
  bounds.push(total);
  bounds = uniqSorted(bounds);
  if (bounds.length < 2) bounds.push(bounds[0]);
  return bounds;
}

/**
 * Times at which the tala draws a bar: every avartanam's end, and every
 * anga's end where the tala shows inner bars, up to `total`.
 */
/** Index of the first value in the ascending list `xs` that is greater than `t`. */
function firstAfter(xs: number[], t: number): number {
  let lo = 0;
  let hi = xs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] > t) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** Which row (between consecutive `bounds`) time `t` falls in, the same test as r0 - EPS <= t < r1 - EPS; -1 for none. */
function rowOf(bounds: number[], t: number): number {
  const i = firstAfter(bounds, t + EPS) - 1; // last bound with bound - EPS <= t
  return i >= 0 && i < bounds.length - 1 ? i : -1;
}

function barTimes(seg: Segment, total: number): number[] {
  const tala = seg.tala;
  if (!tala || !tala.segments || !(tala.beats > 0)) return [];
  const out: number[] = [];
  for (let a = 0; a * tala.beats < total - EPS; a++) {
    let acc = 0;
    for (const sgm of tala.segments) {
      acc += sgm;
      if (acc < tala.beats - EPS && !tala.innerBars) continue;
      out.push(a * tala.beats + acc);
    }
  }
  return out;
}

/**
 * A swara or pause that runs across a bar is written as it is in Carnatic
 * notation: the part before the bar, then a karvai (,) after it. A dhirgha
 * swara `sa` becomes `s ||` `,` and a `;` becomes `, ||` `,`. The lyric and
 * the gamaka stay with the swara; a phrase end moves to where the note ends.
 */
export function splitAcrossBars(seg: Segment): void {
  const bars = barTimes(seg, seg.time);
  if (!bars.length) return;
  const out: NoteEvent[] = [];
  for (const ev of seg.events) {
    const splittable = ev.kind === 'swara' || ev.kind === 'karvai' || ev.kind === 'empty';
    const end = ev.t + ev.dur;
    // bars are in time order: find the first one after the note starts, not scan them all
    const cuts: number[] = [];
    if (splittable) for (let i = firstAfter(bars, ev.t + EPS); i < bars.length && bars[i] < end - EPS; i++) cuts.push(bars[i]);
    if (!cuts.length) {
      out.push(ev);
      continue;
    }
    // one matra of this note (a dhirgha swara or a ; is two)
    const unit = ev.kind === 'swara' ? (ev.long ? ev.dur / 2 : ev.dur) : ev.text === ';' || ev.text === '__' ? ev.dur / 2 : ev.dur;
    const points = [ev.t, ...cuts, end];
    for (let i = 0; i < points.length - 1; i++) {
      const t = points[i];
      const dur = points[i + 1] - t;
      const last = i === points.length - 2;
      if (i === 0) {
        const first: NoteEvent = { ...ev, t, dur, phraseEnd: false };
        if (ev.kind === 'swara' && ev.long) {
          first.long = false;
          first.display = ev.note;
        } else if (ev.kind !== 'swara') first.text = ev.kind === 'karvai' ? ',' : '_';
        out.push(first);
      } else {
        const two = Math.abs(dur - 2 * unit) < EPS;
        out.push({
          kind: ev.kind === 'empty' ? 'empty' : 'karvai',
          text: ev.kind === 'empty' ? (two ? '__' : '_') : two ? ';' : ',',
          t,
          dur,
          path: ev.path,
          lyrics: [],
          phraseEnd: last && ev.phraseEnd,
          line: ev.line,
        });
      }
    }
  }
  seg.events = out;
}

/**
 * Times a note or pause must not be joined across: every anga's end (drawn or not), line
 * starts, labels, and the beats when their marks are shown over the swaras, so each mark stays
 * over its own note. The tala decides: a | typed where it has no anga's end is for the reader
 * of the text only, except in Tala: Manual, where the typed bars are the bars.
 */
function joinStops(seg: Segment, bounds: number[]): number[] {
  const out = [...bounds, ...seg.markers.map((mk) => mk.t), ...seg.labels.map((l) => l.t)];
  const tala = seg.tala;
  if (tala?.segments && tala.beats > 0) {
    for (let a = 0; a * tala.beats < seg.time - EPS; a++) {
      let acc = 0;
      for (const sgm of tala.segments) {
        if (tala.inlineMarkers) for (let k = 1; k < sgm - EPS; k++) out.push(a * tala.beats + acc + k);
        out.push(a * tala.beats + (acc += sgm));
      }
    }
  }
  return uniqSorted(out);
}

const HELD = /^[.\-–—]?$/; // a lyric entry that only holds the syllable before it: a dot, a dash or nothing

/**
 * StandardizeNotation: On (first called JoinCommas). Two commas in a row are drawn as one ; and the dots or dashes under
 * them as one. It runs after splitAcrossBars, and nothing is joined across an anga's end,
 * so r | , stays r | , there. A comma with a syllable of its own,
 * after a phrase end or at another speed is left as it is.
 *
 * Except in English, the first comma after a short swara makes it dhirgha, and only the
 * commas after it are paired: s , is sA; s , , is sA ,; s , , , is sA ;; s , , , , is sA ; ,.
 * In English the swara stays short, and of an odd number the first comma stays: s , ;.
 */
function standardizeNotation(seg: Segment, bounds: number[]): void {
  const stops = joinStops(seg, bounds);
  const comma = (ev?: NoteEvent) => !!ev && ev.kind === 'karvai' && ev.text === ',';
  /** Can the comma b be drawn as part of a, the note or comma before it? */
  const holds = (a: NoteEvent, b: NoteEvent) =>
    !a.phraseEnd && Math.abs(a.dur - b.dur) < EPS &&
    a.path.length === b.path.length && a.path.every((id, k) => id === b.path[k]) &&
    b.lyrics.every((l) => !l || HELD.test(l.text)) &&
    !(stops[firstAfter(stops, a.t + EPS)] < b.t + b.dur - EPS); // no stop inside the pair
  const joins = (a: NoteEvent, b?: NoteEvent) => comma(a) && comma(b) && holds(a, b!);
  const out: NoteEvent[] = [];
  let script: string = seg.events.find((ev) => ev.lang)?.lang?.lang ?? 'english'; // of the last swara
  for (let i = 0; i < seg.events.length; ) {
    let n = 1;
    while (joins(seg.events[i + n - 1], seg.events[i + n])) n++;
    const run = seg.events.slice(i, i + n);
    i += n;
    const held = out[out.length - 1];
    const english = (held?.lang?.lang ?? script) === 'english';
    if (held?.lang) script = held.lang.lang;
    if (comma(run[0]) && held?.kind === 'swara' && !held.long) {
      if (english) {
        if (n % 2) out.push(run.shift()!); // also just after an anga's end: r | , ;
      } else if (holds(held, run[0])) {
        const { phraseEnd, phraseLen } = run.shift()!;
        out[out.length - 1] = { ...held, long: true, display: DHIRGHA[held.note!], dur: held.dur * 2, phraseEnd, phraseLen };
      }
    }
    for (let k = 0; k < run.length; k += 2) {
      const a = run[k];
      const b = run[k + 1];
      if (!b) {
        out.push(a);
        continue;
      }
      const lyrics = Array.from({ length: Math.max(a.lyrics.length, b.lyrics.length) }, (_, li) => (a.lyrics[li]?.text ? a.lyrics[li] : b.lyrics[li] ?? a.lyrics[li]));
      out.push({ ...a, text: ';', dur: a.dur + b.dur, lyrics, phraseEnd: b.phraseEnd, phraseLen: b.phraseLen });
    }
  }
  seg.events = out;
}

export function layoutSegment(seg: Segment): void {
  const tala = seg.tala && seg.tala.segments ? seg.tala : null;
  const manual = seg.tala ? seg.tala.manual : 0;
  const A = tala ? tala.beats : 0;
  const total = seg.time;
  seg.rows = [];
  if (!seg.events.length && !seg.labels.length) return;
  splitAcrossBars(seg);

  const bounds = rowBounds(seg);
  if (seg.standardizeNotation) standardizeNotation(seg, bounds);
  const showPhrase = seg.phraseEnds.style !== 'hide' || seg.phraseEnds.space > 0;
  const gapLayout = seg.layout === 'gitam' || seg.layout === 'varnam';

  // sort the notes and labels into their rows once (filtering them all for every row
  // made long songs slow down with the square of their length)
  const eventsByRow: NoteEvent[][] = bounds.map(() => []);
  for (const ev of seg.events) {
    const r = rowOf(bounds, ev.t);
    if (r >= 0) eventsByRow[r].push(ev);
  }
  const labelByRow: (typeof seg.labels)[number][] = [];
  for (const l of seg.labels) {
    const r = rowOf(bounds, l.t);
    if (r >= 0 && !labelByRow[r]) labelByRow[r] = l;
  }

  for (let r = 0; r < bounds.length - 1; r++) {
    const r0 = bounds[r];
    const r1 = bounds[r + 1];
    const events = eventsByRow[r];
    if (!events.length && r > 0) continue;
    const markers: Marker[] = [];
    const gaps: Gap[] = [];
    let inline: InlineMark[] = [];
    const rowEvents = events.map((ev) => ({ ...ev, t: ev.t - r0 }));
    const contentEnd = Math.min(r1, total) - r0;
    const width = r1 - r0;

    const lab = labelByRow[r] || (r === 0 ? seg.labels[0] : undefined);

    // tala markers
    if (tala && tala.segments) {
      const marks: { t: number; kind: 'avarta' | 'anga' | 'akshara' | 'end' | 'angaEnd' }[] = [];
      const firstAvarta = Math.floor((r0 + EPS) / A);
      for (let a = firstAvarta; a * A < r1 + EPS; a++) {
        let acc = 0;
        tala.segments.forEach((sgm, i) => {
          const abs = a * A + acc;
          for (let k = 0; k < sgm - EPS; k++) {
            const t = abs + k;
            if (t >= r0 - EPS && t < r1 - EPS) marks.push({ t: t - r0, kind: i === 0 && k === 0 ? 'avarta' : k === 0 ? 'anga' : 'akshara' });
          }
          acc += sgm;
          const end = a * A + acc;
          if (end > r0 + EPS && end <= r1 + EPS && end - r0 <= contentEnd + EPS) {
            marks.push({ t: end - r0, kind: i === tala.segments!.length - 1 ? 'end' : 'angaEnd' });
          }
        });
      }
      if (manual === 1 && tala.inlineMarkers) {
        for (const mk of marks) {
          if (mk.kind === 'avarta') inline.push({ t: mk.t, kind: '||' });
          else if (mk.kind === 'anga') inline.push({ t: mk.t, kind: tala.innerBars ? '|' : '*' });
          else if (mk.kind === 'akshara') inline.push({ t: mk.t, kind: '*' });
        }
        inline = inline.filter((mk) => mk.t <= contentEnd + EPS);
      } else {
        for (const mk of marks) {
          if (mk.kind === 'end') markers.push({ t: mk.t, kind: '||' });
          else if (mk.kind === 'angaEnd') {
            if (tala.innerBars) markers.push({ t: mk.t, kind: '|' });
            else if (seg.grouping) gaps.push({ t: mk.t, size: 'anga' });
          } else if (mk.kind === 'akshara' && gapLayout && seg.grouping && mk.t > EPS) gaps.push({ t: mk.t, size: 'akshara' });
        }
      }
    } else {
      // manual mode 2: markers exactly where the user wrote them
      const explicit = seg.markers.filter((mk) => mk.t >= r0 - EPS && mk.t <= r1 + EPS && !(mk.t > r1 - EPS && r < bounds.length - 2));
      for (const mk of explicit) {
        if (seg.tala && seg.tala.inlineMarkers) inline.push({ t: mk.t - r0, kind: mk.kind });
        else markers.push({ t: mk.t - r0, kind: mk.kind });
      }
    }

    for (const ev of rowEvents) if (ev.phraseEnd && (seg.phraseEnds.space > 0 || (ev.phraseLen || 1) > 1)) gaps.push({ t: ev.t + ev.dur, size: 'phrase' });

    // speed lines: runs of events sharing the same ( ) group at each depth
    const groups: SpeedGroup[] = [];
    const maxDepth = rowEvents.reduce((d, ev) => Math.max(d, ev.path.length), 0);
    for (let k = 0; k < maxDepth; k++) {
      let run: { id: number; start: number; end: number } | null = null;
      const flush = () => {
        if (run) groups.push({ start: run.start, end: run.end, depth: k + 1 });
        run = null;
      };
      for (const ev of rowEvents) {
        const id = ev.path[k];
        if (id === undefined) {
          flush();
          continue;
        }
        if (run && (run as { id: number }).id === id) (run as { end: number }).end = ev.t + ev.dur;
        else {
          flush();
          run = { id, start: ev.t, end: ev.t + ev.dur };
        }
        if (ev.phraseEnd && (showPhrase || (ev.phraseLen || 1) > 1)) flush();
      }
      flush();
    }

    // alignment intervals: the row is cut at every marker / gap; in the
    // automatic layouts intervals at the same place in the tala line up.
    const cuts = new Set<number>([0, +width.toFixed(6)]);
    for (const mk of markers) cuts.add(+mk.t.toFixed(6));
    for (const g of gaps) if (g.size !== 'phrase') cuts.add(+g.t.toFixed(6));
    const sorted = Array.from(cuts).filter((t) => t >= 0 && t <= width + EPS).sort((a, b) => a - b);
    const pattern = tala ? (tala.rowsPerAvarta === 2 ? A : A * (seg.perRow || tala.perRow)) : 0;
    const align = !!(tala && !manual && !seg.compact);
    const intervals: Interval[] = [];
    for (let i = 0; i < sorted.length - 1; i++) {
      const t0 = sorted[i];
      const t1 = sorted[i + 1];
      const mk = markers.find((x) => Math.abs(x.t - t1) < EPS);
      const gp = gaps.find((x) => x.size !== 'phrase' && Math.abs(x.t - t1) < EPS);
      intervals.push({
        t0,
        t1,
        key: align ? Math.round(((((r0 + t0) % pattern) + pattern) % pattern) * 1e4) : null,
        sep: mk ? mk.kind : gp ? (gp.size as 'akshara' | 'anga') : null,
      });
    }

    const nLyr = rowEvents.reduce((n, ev) => Math.max(n, ev.lyrics.length), 0);
    const lyricLines = [];
    for (let li = 0; li < nLyr; li++) {
      lyricLines.push(
        rowEvents
          .filter((ev) => ev.lyrics[li] && ev.lyrics[li]!.text !== '')
          .map((ev) => ({ t: ev.t, text: ev.lyrics[li]!.text, lang: ev.lyrics[li]!.lang, missing: ev.lyrics[li]!.missing })),
      );
    }

    const row: Row = {
      width,
      events: rowEvents,
      groups,
      markers,
      gaps,
      inline,
      label: lab ? lab.text : null,
      align,
      intervals,
      leadMarker: markers.find((x) => x.t < EPS)?.kind ?? null,
      lyricLines,
    };
    seg.rows.push(row);
  }
}
