import { useEffect, useRef, useState } from 'react';
import type React from 'react';
import { splitRagaNames } from '../engine/ragaNames';

/** How a language is named on a Raga line. */
const LANG_WORD: Record<string, string> = { english: 'English', kannada: 'Kannada', telugu: 'Telugu', tamil: 'Tamil', malayalam: 'Malayalam', devanagari: 'Sanskrit' };
import { RagaPicker } from './RagaPicker';
import type { Raga } from '../lib/ragas';
import { isScaleOf, scaleOf } from '../lib/raga-scale';
import { LABEL_COLOR, LYRIC_COLOR } from '../engine/heading';
import { Modal } from '../components/Modal';
import { FONT_STYLES, normaliseLang, parse, parseTala, parseFontStyle, parseGati, parseHeading, parseMargin, parseMargins, writeMargins, DEFAULT_MARGIN, render, styleFamilies, swaraSample, SWARA_RE, transliterate, type FontStyle, type Lang } from '../engine';
import { Icon } from '../components/Icons';
import { DIRECTIVE_GROUPS, DIRECTIVES, GROUP_ORDER, LANG_OPTIONS, LAYOUT_OPTIONS, type DirectiveInfo } from '../lib/directives';
import { Check, Chevron, Field, Select, onRadioKeys } from './common';

export type AssistMode =
  | { kind: 'pick' }
  | { kind: 'help'; which: 'S' | 'L' }
  | { kind: 'form'; name: FormName; value: string; range?: [number, number]; context?: string; line?: string };

const PREFS = ['SwaraPrefs', 'LyricPrefs', 'HeadingPrefs', 'GamakaPrefs', 'LabelPrefs'] as const;
type PrefsName = (typeof PREFS)[number];
export type FormName =
  | 'Tala' | 'Gati' | 'Layout' | 'DefaultSpeed' | 'Language' | 'LanguageFont' | 'Heading' | 'Section' | 'Text'
  | 'SpeedMarks' | 'PhraseEnds' | 'Title' | 'Orientation' | 'Spacing' | 'Grouping' | 'JoinCommas' | 'AvartanamsPerLine' | 'SongInfo' | 'SongBreak' | 'LyricGap' | 'Scale' | PrefsName;
export const FORM_NAMES: FormName[] = [
  'Tala', 'Gati', 'Layout', 'DefaultSpeed', 'Language', 'LanguageFont', 'Heading', 'Section', 'Text',
  'SpeedMarks', 'PhraseEnds', 'Title', 'Orientation', 'Spacing', 'Grouping', 'JoinCommas', 'AvartanamsPerLine', 'SongInfo', 'SongBreak', 'LyricGap', 'Scale', ...PREFS,
];

/** Raga, Arohana and Avarohana lines are edited together in the Scale form. */
export const SCALE_LINE = /^\s*(raga|ragam|arohana|arohanam|avarohana|avarohanam)\s*:/i;

/** The form a directive opens, if any. */
export function formFor(name: string): FormName | null {
  if (SCALE_LINE.test(name + ':')) return 'Scale';
  return (FORM_NAMES as string[]).includes(name) ? (name as FormName) : null;
}

/** Work out what Assist should show for the current line. */
export function assistModeFor(line: string): AssistMode {
  if (SCALE_LINE.test(line)) return { kind: 'form', name: 'Scale', value: line };
  const m = line.match(/^\s*([A-Za-z]+)\s*(?::\s*(.*))?$/);
  const name = m ? DIRECTIVES.find((d) => d.name.toLowerCase() === m[1].toLowerCase())?.name : undefined;
  if (name && (FORM_NAMES as string[]).includes(name)) return { kind: 'form', name: name as FormName, value: m![2] ?? '' };
  if (name === 'S' || name === 'L') return { kind: 'help', which: name };
  return { kind: 'pick' };
}

/** One row of the syntax help: what to type, and what it means. */
function Ex({ code, children }: { code: React.ReactNode; children: React.ReactNode }) {
  return (
    <li>
      <span className="syn-code">{code}</span>
      <span className="syn-what">{children}</span>
    </li>
  );
}

function SyntaxHelp() {
  return (
    <div className="syntax-help">
      <h4>Swaras (an <code>S:</code> line)</h4>
      <p className="syn-lead">Separate swaras with spaces.</p>
      <ul className="syn-list">
        <Ex code={<code>s r g m p d n</code>}>Short swaras: one mātra each</Ex>
        <Ex code={<code>sA rI gA mA pA dA nI</code>}>
          Long (dīrgha) swaras: two mātras each. The capital vowel makes them easy to spot; <code>sa ri ga</code> and <code>S R G</code> work too
        </Ex>
        <Ex code={<><code>r1 g3 m2</code> &nbsp;<code>rI2</code></>}>Swara variant, shown as a small number; long swaras take one too</Ex>
        <Ex code={<><code>s'</code> &nbsp;<code>p`</code> &nbsp;<code>sA'</code></>}>Upper octave (dot above), lower octave (dot below), for short and long swaras. Double it for two octaves: <code>s''</code></Ex>
        <Ex code={<><code>,</code> &nbsp;<code>;</code></>}>Pause of one mātra, or two</Ex>
        <Ex code={<code>( s r g m )</code>}>Twice as fast. Brackets inside brackets go faster still</Ex>
        <Ex code={<><code>_</code> &nbsp;<code>__</code></>}>Empty space, one or two mātras</Ex>
        <Ex code={<code>=</code>}>Same as before, for one akshara</Ex>
        <Ex code={<><code>p~</code> &nbsp;<code>n(w)</code></>}>Gamaka after a swara: <code>~ ~~ ^ / // \ \\</code>, or any text in brackets</Ex>
        <Ex code={<code>p-</code>}>End of a phrase (where to breathe)</Ex>
        <Ex code={<><code>|</code> &nbsp;<code>||</code></>}>Bar lines. Optional: the tala places them for you</Ex>
        <Ex code={<code>S: "1)" s r g</code>}>A label at the start of the line, in quotes</Ex>
      </ul>

      <h4>Lyrics (an <code>L:</code> line, under its swaras)</h4>
      <ul className="syn-list">
        <Ex code={<code>sa ri ga</code>}>One syllable for each swara and each pause. Use <code>_</code> where nothing is sung</Ex>
        <Ex code={<code>SmartLyricMode</code>}>Add this line once, and give syllables only for swaras; pauses are skipped for you</Ex>
        <Ex code={<code>A I U E O</code>}>Capitals are long vowels: <code>rAma</code> = rāma</Ex>
        <Ex code={<code>T D N L</code>}>Capitals are the retroflex sounds: ṭa ḍa ṇa ḷa</Ex>
        <Ex code={<><code>S</code> &nbsp;<code>Sh</code></>}>śa and ṣa</Ex>
      </ul>
    </div>
  );
}

interface Props {
  mode: AssistMode | null;
  onClose: () => void;
  /** replace the current line with text (or insert on a new line when insert=true) */
  onApply: (text: string, insert: boolean) => void;
  /** open a form for a directive chosen from the picker */
  onChooseForm: (name: FormName) => void;
  currentLineBlank: boolean;
}

export function AssistDialog({ mode, onClose, onApply, onChooseForm, currentLineBlank }: Props) {
  if (!mode) return null;
  if (mode.kind === 'help') {
    return (
      <Modal title={mode.which === 'S' ? 'Swara line' : 'Lyric line'} open onClose={onClose}>
        <SyntaxHelp />
      </Modal>
    );
  }
  if (mode.kind === 'pick') {
    const choose = (d: DirectiveInfo) => {
      const form = formFor(d.name);
      if (form) onChooseForm(form);
      else onApply(d.template, !currentLineBlank);
    };
    const byOrder = (a: DirectiveInfo, b: DirectiveInfo) => GROUP_ORDER.indexOf(a.name) - GROUP_ORDER.indexOf(b.name);
    return (
      <Modal title="Add a directive" open onClose={onClose} dismiss="cancel" wide>
        <div className="pick-groups">
          {DIRECTIVE_GROUPS.map((g) => (
            <section key={g.id} className="pick-group" aria-labelledby={'pg-' + g.id}>
              <h3 id={'pg-' + g.id}>{g.title}</h3>
              <ul className="list-group" role="list">
                {DIRECTIVES.filter((d) => d.group === g.id)
                  .sort(byOrder)
                  .map((d) => (
                    <li key={d.name}>
                      <button type="button" className="list-row" onClick={() => choose(d)} title={formFor(d.name) ? 'Opens a form' : 'Adds the line'}>
                        <span className="list-text">
                          <b>{d.name}</b>
                          <span>{d.help}</span>
                        </span>
                        {formFor(d.name) && <Chevron />}
                      </button>
                    </li>
                  ))}
              </ul>
              <p className="list-footer">{g.about}</p>
            </section>
          ))}
        </div>
        <details className="pick-syntax">
          <summary>How to write swaras and lyrics</summary>
          <SyntaxHelp />
        </details>
      </Modal>
    );
  }
  return (
    <Untouched key={mode.name + mode.value} existing={!!mode.value.trim()} onClose={onClose}>
      {(apply) =>
        mode.name === 'Scale' ? (
          <ScaleForm value={mode.value} line={mode.line ?? mode.value} context={mode.context || ''} onClose={onClose} onApply={(t, filledIn) => (filledIn ? onApply(t, false) : apply(() => onApply(t, false)))} />
        ) : (
          <DirectiveForm name={mode.name} value={mode.value} onClose={onClose} onApply={(t) => apply(() => onApply(t, false))} />
        )
      }
    </Untouched>
  );
}

/**
 * OK on a form for a line that is already there, with nothing changed, leaves the line
 * exactly as it was typed (its spelling, capitals and option order) instead of
 * rewriting it the form's way. Any typing, choice or button inside the form counts as a change.
 */
function Untouched({ existing, onClose, children }: { existing: boolean; onClose: () => void; children: (apply: (run: () => void) => void) => React.ReactNode }) {
  const touched = useRef(false);
  const mark = (e: React.SyntheticEvent) => {
    const t = e.target as HTMLElement;
    if (e.type === 'click' && (!t.closest('button, [role=option]') || t.closest('menu'))) return;
    touched.current = true;
  };
  return (
    <div onChangeCapture={mark} onInputCapture={mark} onClickCapture={mark} style={{ display: 'contents' }}>
      {children((run) => (existing && !touched.current ? onClose() : run()))}
    </div>
  );
}

function DirectiveForm({ name, value, onClose, onApply }: { name: FormName; value: string; onClose: () => void; onApply: (text: string) => void }) {
  const footer = (apply: () => void) => (
    <>
      <button type="button" onClick={onClose}>Cancel</button>
      <button type="button" className="primary" onClick={apply}>OK</button>
    </>
  );

  if (name === 'Tala') return <TalaForm value={value} onClose={onClose} onApply={onApply} footer={footer} />;
  if (name === 'Heading' || name === 'Section' || name === 'Text') return <HeadingForm kind={name} value={value} onClose={onClose} onApply={onApply} footer={footer} />;
  if (name === 'LanguageFont') return <LanguageFontForm value={value} onClose={onClose} onApply={onApply} footer={footer} />;
  if (name === 'Language') return <LanguageForm value={value} onClose={onClose} onApply={onApply} footer={footer} />;
  if (name === 'Gati') {
    const g = parseGati(value) || 'catusra';
    return (
      <SimpleForm
        title="Gati"
        label="Gati"
        prefix="Gati: "
        initial={GATI_OPTIONS.find(([o]) => o.toLowerCase() === g)?.[0] || 'Catusra'}
        options={GATI_OPTIONS}
        hint="Changes the gati (nadai) from the next swara. In third speed, tiśra, khaṇḍa, miśra and saṅkīrṇa show 3, 5, 7 or 9 swaras per akshara; choose catuśra to go back to the usual 4."
        onClose={onClose}
        onApply={onApply}
        footer={footer}
      />
    );
  }
  if (name === 'SpeedMarks')
    return (
      <SimpleForm title="Speed marks" label="Draw speed lines" prefix="SpeedMarks: " initial={/^above$/i.test(value.trim()) ? 'above' : 'below'}
        options={[['below', 'Below the swaras (default)'], ['above', 'Above the swaras']]}
        hint="Speed lines group the faster swaras written in ( ). Applies from the next swara line." onClose={onClose} onApply={onApply} footer={footer} />
    );
  if (name === 'Orientation') return <OrientationForm value={value} onClose={onClose} onApply={onApply} footer={footer} />;
  if (name === 'AvartanamsPerLine') {
    const n = parseInt(value, 10);
    return (
      <SimpleForm title="Avartanams per line" label="On each line" prefix="AvartanamsPerLine: " initial={n >= 1 && n <= 8 ? String(n) : /default|auto/i.test(value) ? 'Default' : '1'}
        options={[['1', '1 avartanam'], ...[2, 3, 4, 5, 6, 7, 8].map((k): [string, string] => [String(k), k + ' avartanams']), ['Default', 'Default — the tala’s usual number']]}
        hint="How many avartanams (tala cycles) the typesetter puts on a line before starting a new one. Most talas have one by default; Rupaka Capu and Misra Capu have two, and Khanda Capu four. Applies from the next swara line, and stays until you change it. It has no effect with Manual line breaks." onClose={onClose} onApply={onApply} footer={footer} />
    );
  }
  if (name === 'SongInfo') return <SongInfoForm value={value} onClose={onClose} onApply={onApply} footer={footer} />;
  if (name === 'Grouping') {
    return (
      <SimpleForm title="Grouping" label="Gaps between beats" prefix="Grouping: " initial={/^(off|no|hide)$/i.test(value.trim()) ? 'Off' : 'On'}
        options={[['On', 'On — a gap after each beat (default)'], ['Off', 'Off — swaras run on evenly up to the bar']]}
        hint="In capu talas the beats inside an avartanam are set apart by a gap, and in the gitam and varnam layouts every akshara is. Off removes those gaps, so only the bars divide the line. Applies from the next swara line." onClose={onClose} onApply={onApply} footer={footer} />
    );
  }
  if (name === 'JoinCommas') {
    return (
      <SimpleForm title="Join commas" label="Commas after a swara" prefix="JoinCommas: " initial={/^(off|no)$/i.test(value.trim()) ? 'Off' : 'On'}
        options={[['On', 'On — drawn as long swaras and semicolons'], ['Off', 'Off — drawn as typed (default)']]}
        hint="The first comma after a short swara makes it long, and the rest are joined in pairs: s , , becomes sA , and s , , , becomes sA ;. In English the swara stays short: s , ;. Nothing is joined across an anga’s end or a | you typed, and your text is not changed. Applies from the next swara line." onClose={onClose} onApply={onApply} footer={footer} />
    );
  }
  if (name === 'Spacing') {
    const v = value.trim().toLowerCase();
    return (
      <SimpleForm title="Spacing" label="Room between swaras" prefix="Spacing: " initial={/^(tight|compact)$/.test(v) ? 'Tight' : /^(wide|loose)$/.test(v) ? 'Wide' : 'Normal'}
        options={[['Tight', 'Tight — the most on a line'], ['Normal', 'Normal (default)'], ['Wide', 'Wide — airy, as in earlier versions']]}
        hint="How much room there is between swaras, between lyric syllables and around the bars. Applies from the next swara line. For something in between, type a percentage instead, such as Spacing: 85." onClose={onClose} onApply={onApply} footer={footer} />
    );
  }
  if (name === 'SongBreak') return <SongBreakForm value={value} onClose={onClose} onApply={onApply} footer={footer} />;
  if (name === 'LyricGap') return <LyricGapForm value={value} onClose={onClose} onApply={onApply} footer={footer} />;
  if (name === 'PhraseEnds') return <PhraseEndsForm value={value} onClose={onClose} onApply={onApply} footer={footer} />;
  if (name === 'Title') return <TitleForm value={value} onClose={onClose} onApply={onApply} footer={footer} />;
  if ((PREFS as readonly string[]).includes(name)) return <PrefsForm name={name as PrefsName} value={value} onClose={onClose} onApply={onApply} footer={footer} />;
  if (name === 'Layout') return <LayoutForm value={value} onClose={onClose} onApply={onApply} footer={footer} />;
  return <SimpleForm title="Default speed" label="Speed" prefix="DefaultSpeed: " initial={value.trim() || '1'} onClose={onClose} onApply={onApply} footer={footer}
      options={[['0', '0 — first speed (1 swara per akshara)'], ['1', '1 — second speed (2 per akshara)'], ['2', '2 — third speed (4 per akshara)']]} />;
}

const GATI_OPTIONS: [string, string][] = [
  ['Tisra', 'Tiśra (3)'],
  ['Catusra', 'Catuśra (4) — the usual'],
  ['Khanda', 'Khaṇḍa (5)'],
  ['Misra', 'Miśra (7)'],
  ['Sankirna', 'Saṅkīrṇa (9)'],
];

type FormProps = { value: string; onClose: () => void; onApply: (t: string) => void; footer: (apply: () => void) => React.ReactNode };

function SimpleForm(p: { title: string; label: string; prefix: string; options: [string, string][]; initial: string; hint?: string; onClose: () => void; onApply: (t: string) => void; footer: FormProps['footer'] }) {
  const [v, setV] = useState(p.options.some(([o]) => o === p.initial) ? p.initial : p.options[0][0]);
  return (
    <Modal title={p.title} open onClose={p.onClose} footer={p.footer(() => p.onApply(p.prefix + v))}>
      <div className="form-grid">
        <Field id="a-simple" label={p.label}>
          <Select id="a-simple" value={v} onChange={setV} options={p.options} />
        </Field>
      </div>
      {p.hint && <p className="hint">{p.hint}</p>}
    </Modal>
  );
}

const PHRASE_STYLES: [string, string][] = [
  ['Hide', 'Hidden (default)'],
  ['Show', 'Shown as a hyphen'],
  ['Handle', 'Small corner mark'],
  ['HandleThick', 'Thick corner mark'],
];

function PhraseEndsForm({ value, onClose, onApply, footer }: FormProps) {
  const parts = value.split(',').map((x) => x.trim());
  const [style, setStyle] = useState(PHRASE_STYLES.find(([v]) => v.toLowerCase() === (parts[0] || '').toLowerCase())?.[0] || 'Hide');
  const sm = (parts[1] || '').match(/^(\d+(?:\.\d+)?)\s*(in|px)?$/i);
  const [space, setSpace] = useState(sm ? sm[1] : '');
  const [unit, setUnit] = useState(sm && sm[2] && sm[2].toLowerCase() === 'in' ? 'in' : 'px');
  const ok = !space.trim() || /^\d+(\.\d+)?$/.test(space.trim());
  const apply = () => ok && onApply('PhraseEnds: ' + style + (space.trim() ? ',' + space.trim() + (unit === 'in' ? 'in' : '') : ''));
  return (
    <Modal title="Phrase ends" open onClose={onClose} footer={footer(apply)}>
      <div className="form-grid">
        <Field id="a-pe-style" label="Mark">
          <Select id="a-pe-style" value={style} onChange={setStyle} options={PHRASE_STYLES} />
        </Field>
        <Field id="a-pe-space" label="Extra space">
          <div className="inline-fields">
            <input id="a-pe-space" type="number" min="0" step="any" inputMode="decimal" placeholder="5 (default)" value={space} onChange={(e) => setSpace(e.target.value)} aria-invalid={!ok} />
            <Select id="a-pe-unit" value={unit} onChange={setUnit} options={[['px', 'pixels'], ['in', 'inches']]} />
          </div>
        </Field>
      </div>
      <p className="hint">A phrase end is a hyphen after a swara (<code>p-</code>), e.g. where to breathe. A phrase end leaves 5 pixels of space and splits a speed line unless you set another amount; 0 means no space, and 0.45 inches is a good start for manual-mode layouts.</p>
    </Modal>
  );
}

function SongBreakForm({ value, onClose, onApply, footer }: FormProps) {
  const now = value.trim().match(/^(\d+(?:\.\d+)?)\s*(px|mm|cm|in)?$/i);
  const [gap, setGap] = useState(now ? now[1] : '');
  const [unit, setUnit] = useState(now && now[2] ? now[2].toLowerCase() : 'px');
  const ok = !gap.trim() || /^\d+(\.\d+)?$/.test(gap.trim());
  const apply = () => ok && onApply('SongBreak' + (gap.trim() ? ': ' + gap.trim() + (unit === 'px' ? '' : unit) : ''));
  return (
    <Modal title="Song break" open onClose={onClose} footer={footer(apply)}>
      <div className="form-grid">
        <Field id="a-sb-gap" label="Gap">
          <div className="inline-fields">
            <input id="a-sb-gap" type="number" min="0" step="any" inputMode="decimal" placeholder="Default: 24" value={gap} onChange={(e) => setGap(e.target.value)} aria-invalid={!ok} />
            <Select id="a-sb-unit" value={unit} onChange={setUnit} options={[['px', 'pixels'], ['mm', 'mm'], ['cm', 'cm'], ['in', 'inches']]} />
          </div>
        </Field>
      </div>
      <p className="hint">Ends the line, leaves a gap and starts the tala cycle again, so the parts of a song stand apart. The gap is there before a heading too.</p>
      <p className="hint">Leave the gap empty for the usual 24 pixels, about one blank line. You can also type it straight into the editor, such as <code>SongBreak: 40</code> or <code>SongBreak: 10mm</code>.</p>
      <p className="hint">
        <b>For the whole document:</b> write <code>SongBreak: 40</code> at the top with the other settings, before the first heading or swara line. Every plain <code>SongBreak</code> then uses that gap,
        and a size written further down is just for that one break.
      </p>
    </Modal>
  );
}

function LyricGapForm({ value, onClose, onApply, footer }: FormProps) {
  const now = value.trim().match(/^(-?\d+(?:\.\d+)?)\s*(px)?$/i);
  const [gap, setGap] = useState(now ? now[1] : '');
  const n = Number(gap);
  const ok = !gap.trim() || (/^-?\d+(\.\d+)?$/.test(gap.trim()) && n >= -8 && n <= 60);
  const apply = () => ok && onApply('LyricGap: ' + (gap.trim() ? +n : 0));
  return (
    <Modal title="Space between swaras and sahitya" open onClose={onClose} footer={footer(apply)}>
      <div className="form-grid">
        <Field id="a-lg-gap" label="Extra space">
          <div className="inline-fields">
            <input id="a-lg-gap" type="number" min="-8" max="60" step="1" inputMode="numeric" placeholder="Default: 0" value={gap} onChange={(e) => setGap(e.target.value)} aria-invalid={!ok} />
            <span className="unit">pixels</span>
          </div>
        </Field>
      </div>
      <p className="hint">Adds the same space between every swara line and the sahitya under it, all through the document, so put it at the top with the other settings.</p>
      <p className="hint">0 is the usual spacing. A negative number, down to −8, brings the sahitya closer.</p>
    </Modal>
  );
}

const UNITS: [string, string][] = [['mm', 'mm'], ['cm', 'cm'], ['in', 'inches']];
const PAGE_MM = { portrait: [210, 297], landscape: [297, 210] } as const;

function OrientationForm({ value, onClose, onApply, footer }: FormProps) {
  const parts = value.split(',');
  const [orient, setOrient] = useState(/^\s*land/i.test(value) ? 'Landscape' : 'Portrait');
  const read = parseMargins(parts.slice(1));
  const now = 'margins' in read ? read.margins : { left: DEFAULT_MARGIN, top: DEFAULT_MARGIN, right: DEFAULT_MARGIN, bottom: DEFAULT_MARGIN };
  const split = (css: string) => css.match(/^([\d.]+)(mm|cm|in)$/) || ['', '12', 'mm'];
  const units = [...new Set([now.left, now.top, now.right, now.bottom].map((c) => split(c)[2]))];
  const [unit, setUnit] = useState(units.length === 1 ? units[0] : 'mm');
  const inUnit = (css: string) => {
    const [, n, u] = split(css);
    if (u === unit) return n;
    const mm = parseMargin(css)?.mm ?? 12;
    return String(+(mm / ({ mm: 1, cm: 10, in: 25.4 } as Record<string, number>)[unit]).toFixed(2));
  };
  const [v, setV] = useState({ left: inUnit(now.left), top: inUnit(now.top), right: inUnit(now.right), bottom: inUnit(now.bottom) });
  const [separate, setSeparate] = useState(now.right !== now.left || now.bottom !== now.top);
  const set = (side: keyof typeof v) => (x: string) => setV((o) => ({ ...o, [side]: x }));
  const css = (n: string) => parseMargin(n.trim() + unit);
  const sides = { left: v.left, top: v.top, right: separate ? v.right : v.left, bottom: separate ? v.bottom : v.top };
  const parsed = Object.fromEntries(Object.entries(sides).map(([k, n]) => [k, css(n)]));
  const bad = (k: string) => !parsed[k] || parsed[k]!.mm > 60;
  const ok = !['left', 'top', 'right', 'bottom'].some(bad);
  const apply = () => {
    if (!ok) return;
    const m = writeMargins({ left: parsed.left!.css, top: parsed.top!.css, right: parsed.right!.css, bottom: parsed.bottom!.css });
    onApply('Orientation: ' + orient + (m ? ',' + m : ''));
  };
  const box = (side: keyof typeof v, label: string) => (
    <Field id={'a-or-' + side} label={label}>
      <input id={'a-or-' + side} type="number" min="0" max={unit === 'in' ? 2.4 : unit === 'cm' ? 6 : 60} step="any" inputMode="decimal"
        value={v[side]} onChange={(e) => set(side)(e.target.value)} aria-invalid={bad(side)} />
    </Field>
  );
  const [pw, ph] = PAGE_MM[orient === 'Landscape' ? 'landscape' : 'portrait'];
  const pct = (k: string, of: number) => Math.min(40, ((parsed[k]?.mm ?? 0) / of) * 100) + '%';
  return (
    <Modal title="Page and margins" open onClose={onClose} footer={footer(apply)}>
      <div className="orient-form">
        <div className="form-grid">
          <Field id="a-or" label="Orientation">
            <Select id="a-or" value={orient} onChange={setOrient} options={[['Portrait', 'Portrait (default)'], ['Landscape', 'Landscape']]} />
          </Field>
          <Field id="a-or-unit" label="Margins in">
            <Select id="a-or-unit" value={unit} onChange={setUnit} options={UNITS} />
          </Field>
          {box('left', separate ? 'Left' : 'Left and right')}
          {box('top', separate ? 'Top' : 'Top and bottom')}
          {separate && box('right', 'Right')}
          {separate && box('bottom', 'Bottom')}
          <span />
          <div className="checks">
            <Check checked={separate} onChange={setSeparate}>Set the right and bottom margins separately</Check>
          </div>
        </div>
        <div className="page-sketch" style={{ aspectRatio: pw + ' / ' + ph }} aria-hidden>
          <div style={{ top: pct('top', ph), right: pct('right', pw), bottom: pct('bottom', ph), left: pct('left', pw) }} />
        </div>
      </div>
      <p className="hint">Margins are the space around the notation on the printed page; the page on screen shows them to scale. The right margin is the same as the left, and the bottom the same as the top, unless you set them separately. Up to 60 mm on any side.</p>
    </Modal>
  );
}

function TitleForm({ value, onClose, onApply, footer }: FormProps) {
  const [title, setTitle] = useState(value.trim().replace(/^"([\s\S]*)"$/, '$1'));
  return (
    <Modal title="Page title" open onClose={onClose} footer={footer(() => onApply('Title: "' + title.replace(/"/g, "'") + '"'))}>
      <div className="form-grid">
        <Field id="a-title" label="Title">
          <input id="a-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. brOva bhAramA" autoFocus />
        </Field>
      </div>
      <p className="hint">Names the document (window title, file name and the print header). It is not printed on the sheet; use a Heading for that.</p>
    </Modal>
  );
}

/** the size each kind of text has when no size is set, in the directive's own points (swaras: 14pt cap / 1.3 ≈ 10.8;
 * lyric, gamaka and label sizes are measured against a 10pt swara, so these reproduce the usual look) */
const PREFS_DEFAULT_PT: Record<PrefsName, string> = { SwaraPrefs: '11', LyricPrefs: '9.5', HeadingPrefs: '10.5', GamakaPrefs: '8', LabelPrefs: '10' };

/** The colours used when none is chosen (notation.css). */
const PREFS_DEFAULT_COLOR: Record<PrefsName, string> = { SwaraPrefs: '#000000', LyricPrefs: LYRIC_COLOR, HeadingPrefs: '#1a1a1a', GamakaPrefs: '#000000', LabelPrefs: LABEL_COLOR };
const PREFS_INFO: Record<PrefsName, { title: string; what: string }> = {
  SwaraPrefs: { title: 'Swara size and colour', what: 'swaras' },
  LyricPrefs: { title: 'Lyric size and colour', what: 'lyrics' },
  HeadingPrefs: { title: 'Heading size and colour', what: 'headings (unless a heading sets its own)' },
  GamakaPrefs: { title: 'Gamaka text size and colour', what: 'text gamakas such as n(w)' },
  LabelPrefs: { title: 'Sangati numbers', what: 'sangati numbers' },
};

/** Any CSS colour -> #rrggbb for <input type="color"> (null if it isn't a colour). */
function toHex(c: string): string | null {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase();
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#010203';
  ctx.fillStyle = c;
  const v = String(ctx.fillStyle);
  return v === '#010203' && c.toLowerCase() !== '#010203' ? null : /^#[0-9a-f]{6}$/i.test(v) ? v : null;
}

function PrefsForm({ name, value, onClose, onApply, footer }: FormProps & { name: PrefsName }) {
  const parts = value.split(',').map((x) => x.trim()).filter(Boolean);
  // rgb(…) contains commas: rejoin it
  const joined = value.match(/rgba?\([^)]*\)/i)?.[0];
  const sizeIn = parts.find((p) => /^\d+(\.\d+)?$/.test(p)) || '';
  const colorIn = joined || parts.find((p) => !/^\d+(\.\d+)?$/.test(p) && !/^\d/.test(p)) || '';
  const [size, setSize] = useState(sizeIn);
  const [useColor, setUseColor] = useState(!!colorIn && !!toHex(colorIn));
  const [color, setColor] = useState(toHex(colorIn) || PREFS_DEFAULT_COLOR[name]);
  const [colorTouched, setColorTouched] = useState(false);
  const isLabel = name === 'LabelPrefs';
  // a new LabelPrefs starts as the numbers look now (italic); an existing one shows what it says
  const [bold, setBold] = useState(parts.some((p) => /^bold$/i.test(p)));
  const [italic, setItalic] = useState(value.trim() ? parts.some((p) => /^italic$/i.test(p)) : true);
  const [underline, setUnderline] = useState(parts.some((p) => /^underline$/i.test(p)));
  const ok = !size.trim() || (/^\d+(\.\d+)?$/.test(size.trim()) && +size >= 6 && +size <= 48);
  const apply = () => {
    if (!ok) return;
    // keep the colour as written (e.g. green, rgb(…)) unless a new one was picked
    const out = [size.trim(), useColor ? (colorTouched || !colorIn ? color : colorIn) : ''];
    if (isLabel) out.push(bold ? 'Bold' : '', italic ? 'Italic' : '', underline ? 'Underline' : '');
    const text = out.filter(Boolean).join(',');
    onApply(isLabel && !text ? name + ':' : name + ': ' + (text || '12'));
  };
  return (
    <Modal title={PREFS_INFO[name].title} open onClose={onClose} footer={footer(apply)}>
      <div className="form-grid">
        <Field id="a-pref-size" label="Size (pt)">
          <input id="a-pref-size" type="number" min="6" max="48" step="0.5" inputMode="decimal" placeholder={'Default: ' + PREFS_DEFAULT_PT[name]} value={size} onChange={(e) => setSize(e.target.value)} aria-invalid={!ok} />
        </Field>
        <span />
        <div className="checks">
          <Check checked={useColor} onChange={setUseColor}>Custom colour</Check>
          {isLabel && <Check checked={bold} onChange={setBold}>Bold</Check>}
          {isLabel && <Check checked={italic} onChange={setItalic}>Italic</Check>}
          {isLabel && <Check checked={underline} onChange={setUnderline}>Underline</Check>}
        </div>
        {useColor && (
          <Field id="a-pref-color" label="Colour">
            <div className="inline-fields">
              <input id="a-pref-color" type="color" value={color} onChange={(e) => { setColor(e.target.value); setColorTouched(true); }} />
              <code>{color}</code>
            </div>
          </Field>
        )}
      </div>
      <p className="hint">
        Applies to {PREFS_INFO[name].what} from this point on. {name === 'SwaraPrefs' ? 'The sheet scales to fit the page, so sizes are relative to each other.' : ''}
      </p>
    </Modal>
  );
}

function LayoutForm({ value, onClose, onApply, footer }: FormProps) {
  const parts = value.split(',').map((x) => x.trim().toLowerCase());
  const [layout, setLayout] = useState(LAYOUT_OPTIONS.some(([o]) => o === parts[0]) ? parts[0] : 'krithi');
  const [lineUp, setLineUp] = useState(!parts.includes('compact'));
  const [fullWidth, setFullWidth] = useState(parts.includes('fullwidth'));
  const apply = () => onApply('Layout: ' + layout + (lineUp ? '' : ',Compact') + (fullWidth ? ',FullWidth' : ''));
  return (
    <Modal title="Layout" open onClose={onClose} footer={footer(apply)}>
      <div className="form-grid">
        <Field id="a-layout" label="Layout">
          <Select id="a-layout" value={layout} onChange={setLayout} options={LAYOUT_OPTIONS} />
        </Field>
        <span />
        <div className="checks">
          <Check checked={lineUp} onChange={setLineUp}>Line up bars across rows</Check>
          <Check checked={fullWidth} onChange={setFullWidth}>Stretch rows to the full page width</Check>
        </div>
      </div>
      <p className="hint">
        Gitam: first speed, space after each akshara. Varnam: second speed, aligned at each akshara. Krithi: second speed, aligned at angas.
        Turn off <i>Line up bars</i> to set each row at its natural width, without extra space to match the rows around it.
      </p>
    </Modal>
  );
}

const SIDES: [string, string][] = [['Left', 'Left'], ['Center', 'Centre'], ['Right', 'Right']];
const RAGA_LINES: [string, string][] = [
  ['Lines', 'Raga, ārōhaṇam, avarōhaṇam on separate lines'],
  ['TwoLines', 'Raga on one line, ārōhaṇam and avarōhaṇam on the next'],
  ['OneLine', 'Raga, ārōhaṇam and avarōhaṇam on one line'],
];

/** SongInfo: where the composer, the raga with its scale, and the tala go. */
function SongInfoForm({ value, onClose, onApply, footer }: FormProps) {
  const parts = value.split(',').map((x) => x.trim().toLowerCase().split(/\s+/));
  const find = (group: RegExp) => parts.find((w) => group.test(w[0] || '')) || [];
  const side = (words: string[]) => (words.includes('left') ? 'Left' : words.includes('right') ? 'Right' : 'Center');
  const rw = find(/^raga/);
  const [composer, setComposer] = useState(side(find(/^composer/)));
  const [raga, setRaga] = useState(side(rw));
  const [lines, setLines] = useState(rw.includes('oneline') ? 'OneLine' : rw.includes('twolines') ? 'TwoLines' : 'Lines');
  const [short, setShort] = useState(rw.includes('short') || parts.some((w) => w.length === 1 && w[0] === 'short'));
  const [mela, setMela] = useState(!rw.includes('nomela'));
  const [tala, setTala] = useState(side(find(/^tala/)));
  const sizeNow = Number((find(/^size$/)[1] || '').replace(/pt$/, ''));
  const [size, setSize] = useState(sizeNow >= 6 && sizeNow <= 40 ? String(sizeNow) : '');
  const sizeOk = !size.trim() || (Number(size) >= 6 && Number(size) <= 40);
  const apply = () =>
    sizeOk &&
    onApply('SongInfo: Composer ' + composer + ', Raga ' + raga + ' ' + lines + (short ? ' Short' : '') + (mela ? '' : ' NoMela') + ', Tala ' + tala + (size.trim() ? ', Size ' + Number(size) : ''));
  return (
    <Modal title="Song details" open onClose={onClose} footer={footer(apply)}>
      <div className="form-grid">
        <Field id="a-si-composer" label="Composer">
          <Select id="a-si-composer" value={composer} onChange={setComposer} options={SIDES} />
        </Field>
        <Field id="a-si-raga" label="Raga and scale">
          <Select id="a-si-raga" value={raga} onChange={setRaga} options={SIDES} />
        </Field>
        <Field id="a-si-lines" label="Raga lines">
          <Select id="a-si-lines" value={lines} onChange={setLines} options={RAGA_LINES} />
        </Field>
        <span />
        <div className="checks">
          <Check checked={short} onChange={setShort}>Short scale labels (Ar / Av, or <span className="kn-sample">ಆ / ಅ</span>)</Check>
          <Check checked={mela} onChange={setMela}>Melakarta after the raga</Check>
        </div>
        <Field id="a-si-tala" label="Tala">
          <Select id="a-si-tala" value={tala} onChange={setTala} options={SIDES} />
        </Field>
        <Field id="a-si-size" label="Text size (pt)">
          <input id="a-si-size" type="number" min="6" max="40" step="0.5" inputMode="decimal" placeholder="Default: 10.5" value={size} onChange={(e) => setSize(e.target.value)} aria-invalid={!sizeOk} />
        </Field>
      </div>
      <p className="hint">Details on the same side stack in this order: composer, raga and scale, tala.</p>
      <p className="hint">The tala appears only when “Show the tala on the page” is ticked on the Tala line.</p>
      <p className="hint">Text size uses the same points as headings, from 6 to 40.</p>
    </Modal>
  );
}

type TalaTab = 'common' | 'suladi' | 'capu' | 'more';
type JatiKey = 'tisra' | 'catusra' | 'khanda' | 'misra' | 'sankirna';

const JATI_ROWS: [JatiKey, string, number][] = [
  ['tisra', 'Tiśra', 3],
  ['catusra', 'Catuśra', 4],
  ['khanda', 'Khaṇḍa', 5],
  ['misra', 'Miśra', 7],
  ['sankirna', 'Saṅkīrṇa', 9],
];
const capJati = (j: string) => j.charAt(0).toUpperCase() + j.slice(1);

/** The seven sūḷādi talas: spec name, label, angas, usual jati */
const SULADI_ROWS: [string, string, string, JatiKey][] = [
  ['Dhruva', 'Dhruva', 'laghu · drutam · laghu · laghu', 'catusra'],
  ['Matya', 'Maṭhya', 'laghu · drutam · laghu', 'catusra'],
  ['Rupaka', 'Rūpaka', 'drutam · laghu', 'catusra'],
  ['Jhampa', 'Jhampa', 'laghu · anudrutam · drutam', 'misra'],
  ['Triputa', 'Tripuṭa', 'laghu · drutam · drutam', 'tisra'],
  ['Ata', 'Aṭa', 'laghu · laghu · drutam · drutam', 'khanda'],
  ['Eka', 'Eka', 'laghu', 'catusra'],
];

/** [spec, title, subtitle] */
const COMMON_ROWS: [string, string, string][] = [
  ['Adi', 'Ādi', '8 aksharas: 4 + 2 + 2'],
  ['RupakaCapu', 'Rūpaka', 'In the cāpu style: 2 + 2 + 2'],
  ['KhandaCapu', 'Khaṇḍa cāpu', '5 counts: 2 + 3'],
  ['MisraCapu', 'Miśra cāpu', '7 counts: 3 + 2 + 2'],
];
const CAPU_ROWS: [string, string, string][] = [
  ['TisraCapu', 'Tiśra cāpu', '3 counts: 1 + 2'],
  ['RupakaCapu', 'Rūpaka cāpu', '6 counts: 2 + 2 + 2'],
  ['KhandaCapu', 'Khaṇḍa cāpu', '5 counts: 2 + 3'],
  ['MisraCapu', 'Miśra cāpu', '7 counts: 3 + 2 + 2'],
  ['SankirnaCapu', 'Saṅkīrṇa cāpu', '9 counts: 4 + 5'],
];
const MORE_ROWS: [string, string, string][] = [
  ['KhandaCapu2', 'Khaṇḍa cāpu, 2 per line', 'Instead of the usual 4'],
  ['Dhruva2', 'Dhruva over two lines', 'One avartanam split in half'],
  ['custom', 'Your own', 'Beats in each part, such as 4+2+2'],
  ['Manual', 'No tala', 'Draw the bars yourself with | and ||'],
];

/** Work out which part of the Tala form a written tala belongs to. */
/** the talas that can be set in 2 kaḷai, and what that makes them */
const KALAI_INFO: Record<string, string> = { Adi: '16 aksharas: 8 + 4 + 4', RupakaCapu: '12 counts: 4 + 4 + 4' };

function readTala(main: string): { tab: TalaTab; spec: string; suladi: string; jati: JatiKey; nadai: JatiKey | null; custom: string; kalai: boolean } {
  const out = { tab: 'common' as TalaTab, spec: 'Adi', suladi: 'Triputa', jati: 'tisra' as JatiKey, nadai: null as JatiKey | null, custom: '', kalai: false };
  const t = parseTala(main || 'Adi');
  if ('error' in t) return out;
  if (t.manual === 2) return { ...out, tab: 'more', spec: 'Manual' };
  if (/^\s*(custom\s*)?\d/.test(main)) return { ...out, tab: 'more', spec: 'custom', custom: t.segments?.join('+') || '' };
  if (t.gati && t.gati !== 'catusra') out.nadai = t.gati as JatiKey;
  out.kalai = /2 Kalai/.test(t.name);
  const base = t.name.replace(/\s*\(.*\)$/, '');
  if (t.jati) {
    const row = SULADI_ROWS.find(([n]) => base.endsWith(n));
    if (row) return { ...out, tab: 'suladi', suladi: row[0], jati: t.jati as JatiKey };
  }
  if (base === 'Dhruva' && t.rowsPerAvarta === 2) return { ...out, tab: 'more', spec: 'Dhruva2' };
  if (base === 'Khanda Capu' && t.perRow === 2) return { ...out, tab: 'more', spec: 'KhandaCapu2' };
  const capu = { 'Tisra Capu': 'TisraCapu', 'Rupaka Capu': 'RupakaCapu', 'Khanda Capu': 'KhandaCapu', 'Misra Capu': 'MisraCapu', 'Sankirna Capu': 'SankirnaCapu' }[base];
  if (capu) return { ...out, tab: COMMON_ROWS.some(([s]) => s === capu) ? 'common' : 'capu', spec: capu };
  return out;
}

function TalaForm({ value, onClose, onApply, footer }: FormProps) {
  const parts = value.split(',').map((s) => s.trim());
  const opts = parts.slice(1).map((s) => s.toLowerCase().replace(/\s+/g, ''));
  // the tala and any nadai written after it (",Nadai Tisra")
  const nadaiOpt = parts.slice(1).find((o) => /^(nadai|gati)?\s*(tisra|catusra|khanda|misra|sankirna)\s*(nadai|gati)?$/i.test(o));
  const first = readTala(parts[0] + (nadaiOpt ? ',' + nadaiOpt : ''));
  // the tab on view, and the tab the chosen tala is in (looking at another tab changes nothing)
  const [tab, setTab] = useState<TalaTab>(first.tab);
  const [selTab, setSelTab] = useState<TalaTab>(first.tab);
  const [spec, setSpec] = useState(first.spec);
  const [suladi, setSuladi] = useState(first.suladi);
  const [jati, setJati] = useState<JatiKey>(first.jati);
  const [custom, setCustom] = useState(first.custom);
  const [nadai, setNadai] = useState<JatiKey>(first.nadai || 'catusra');
  const [kalai, setKalai] = useState(first.kalai);
  const [manual, setManual] = useState(opts.includes('manual'));
  const [inline, setInline] = useState(opts.includes('inlinetalamarkers'));
  const [show, setShow] = useState(opts.includes('show'));

  const usual = SULADI_ROWS.find(([n]) => n === suladi)![3];
  const beats = (j: JatiKey, n: string) => {
    const t = parseTala(capJati(j) + '_' + n);
    return 'error' in t ? 0 : t.beats;
  };
  // what the chosen tab writes
  // a jati written out (Khanda_Ata) stays written out, even when it is the tala's usual one
  const wroteJati = /^(tisra|catusra|khanda|misra|sankirna)[_ ]/i.test(parts[0]);
  const chosen =
    selTab === 'suladi'
      ? jati === usual && !wroteJati
        ? suladi
        : capJati(jati) + '_' + suladi
      : selTab === 'more' && spec === 'custom'
        ? custom.replace(/\s+/g, '')
        : kalai && spec === 'Adi'
          ? 'Adi2Kalai'
          : kalai && spec === 'RupakaCapu'
            ? 'RupakaCapu,2 Kalai'
            : spec;
  const noTala = selTab === 'more' && spec === 'Manual';
  const customOk = !(selTab === 'more' && spec === 'custom') || /^\d+(\.\d+)?(\+\d+(\.\d+)?)*$/.test(custom.replace(/\s+/g, ''));
  const apply = () => {
    if (!customOk) return;
    let out = 'Tala: ' + chosen;
    if (!noTala && nadai !== 'catusra') out += ',Nadai ' + capJati(nadai);
    if (!noTala && manual) out += ',Manual';
    if (inline && (manual || noTala)) out += ',InlineTalaMarkers';
    if (show && !noTala) out += ',Show';
    onApply(out);
  };
  const pickSpec = (s: string) => {
    setSpec(s);
    setSelTab(tab);
    if (s === 'custom') setTimeout(() => document.getElementById('a-tala-own')?.focus(), 0);
  };
  const on = (s: string) => selTab !== 'suladi' && spec === s;
  const rows = (list: [string, string, string][]) => (
    <ul className="list-group" role="listbox" aria-label="Tala">
      {list.map(([s, title, sub]) => (
        <li key={s}>
          <button type="button" className="list-row" role="option" aria-selected={on(s)} onClick={() => pickSpec(s)}>
            <span className="list-text">
              <b>{title}</b>
              <span>{sub}</span>
            </span>
            {on(s) && <span className="list-tick"><Icon name="check" /></span>}
          </button>
          {on(s) && KALAI_INFO[s] && (
            <label className="list-row list-switch">
              <span className="list-text">
                <b>2 kaḷai</b>
                <span>{KALAI_INFO[s]}</span>
              </span>
              <span className="switch">
                <input type="checkbox" role="switch" checked={kalai} onChange={(e) => setKalai(e.target.checked)} />
                <span className="track" aria-hidden="true" />
              </span>
            </label>
          )}
          {s === 'custom' && on('custom') && (
            <div className="list-inline-field">
              <input id="a-tala-own" type="text" inputMode="decimal" placeholder="4+2+2" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Beats in each part" aria-invalid={!customOk} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
  const TABS: [TalaTab, string][] = [['common', 'Common'], ['suladi', 'Sūḷādi'], ['capu', 'Cāpu'], ['more', 'More']];
  return (
    <Modal title="Tala" open onClose={onClose} footer={footer(apply)}>
      <div className="segmented tala-tabs" role="tablist" aria-label="Kind of tala">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'common' && (
        <section className="form-section">
          {rows(COMMON_ROWS)}
        </section>
      )}
      {tab === 'suladi' && (
        <>
          <section className="form-section">
            <h3 className="list-head">Sapta tāla</h3>
            <ul className="list-group" role="listbox" aria-label="Sūḷādi tala">
              {SULADI_ROWS.map(([n, title, angas, j]) => (
                <li key={n}>
                  <button
                    type="button"
                    className="list-row"
                    role="option"
                    aria-selected={selTab === 'suladi' && suladi === n}
                    onClick={() => {
                      setSuladi(n);
                      setJati(j);
                      setSelTab('suladi');
                    }}
                  >
                    <span className="list-text">
                      <b>{title}</b>
                      <span>
                        {angas} · {beats(suladi === n ? jati : j, n)} aksharas
                      </span>
                    </span>
                    {selTab === 'suladi' && suladi === n && <span className="list-tick"><Icon name="check" /></span>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <section className="form-section">
            <h3 className="list-head">Jāti</h3>
            <div className="segmented seg-fill" role="radiogroup" aria-label="Jāti" onKeyDown={onRadioKeys}>
              {JATI_ROWS.map(([k, label, n]) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={jati === k}
                  tabIndex={jati === k ? 0 : -1}
                  onClick={() => {
                    setJati(k);
                    setSelTab('suladi');
                  }}
                >
                  {label}
                  <small>{n}</small>
                </button>
              ))}
            </div>
            {jati !== usual && (
              <p className="list-footer">
                {SULADI_ROWS.find(([n]) => n === suladi)![1]} is usually in {JATI_ROWS.find(([k]) => k === usual)![1].toLowerCase()} jāti.
              </p>
            )}
          </section>
        </>
      )}
      {tab === 'capu' && (
        <section className="form-section">
          {rows(CAPU_ROWS)}
        </section>
      )}
      {tab === 'more' && (
        <section className="form-section">
          {rows(MORE_ROWS)}
          {!customOk && custom.trim() !== '' && <p className="list-footer form-error">Write the beats in each part with + between them, such as 4+2+2.</p>}
        </section>
      )}

      {!noTala && (
        <section className="form-section">
          <h3 className="list-head">Nadai</h3>
          <div className="segmented seg-fill" role="radiogroup" aria-label="Nadai" onKeyDown={onRadioKeys}>
            {JATI_ROWS.map(([k, label, n]) => (
              <button key={k} type="button" role="radio" aria-checked={nadai === k} tabIndex={nadai === k ? 0 : -1} onClick={() => setNadai(k)}>
                {label}
                <small>{n}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="form-section">
        <div className="checks stacked">
          {!noTala && <Check checked={manual} onChange={setManual}>Manual line breaks</Check>}
          {(manual || noTala) && <Check checked={inline} onChange={setInline}>Inline tala markers</Check>}
          {!noTala && <Check checked={show} onChange={setShow}>Show the tala on the page</Check>}
        </div>
      </section>
    </Modal>
  );
}

function LanguageForm({ value, onClose, onApply, footer }: FormProps) {
  const parts = value.split(':').map((s) => s.trim().toLowerCase());
  const [lang, setLang] = useState(LANG_OPTIONS.find(([v]) => v.toLowerCase() === parts[0])?.[0] || 'English');
  const [granthasa, setGranthasa] = useState(parts.includes('granthasa'));
  const [noqual, setNoqual] = useState(parts.includes('noqual'));
  const [nochillu, setNochillu] = useState(parts.includes('nochillu'));
  const apply = () =>
    onApply(
      'Language: ' + lang +
        (lang === 'Tamil' ? (granthasa ? ':granthasa' : '') + (noqual ? ':noqual' : '') : '') +
        (lang === 'Malayalam' && nochillu ? ':nochillu' : ''),
    );
  return (
    <Modal title="Language" open onClose={onClose} footer={footer(apply)}>
      <div className="form-grid">
        <Field id="a-lang" label="Language">
          <Select id="a-lang" value={lang} onChange={setLang} options={LANG_OPTIONS} />
        </Field>
        {lang === 'Tamil' && (
          <>
            <span />
            <div className="checks">
              <Check checked={granthasa} onChange={setGranthasa}>Use ஶ for S</Check>
              <Check checked={noqual} onChange={setNoqual}>No qualifiers (க² க³ …)</Check>
            </div>
          </>
        )}
        {lang === 'Malayalam' && (
          <>
            <span />
            <div className="checks">
              <Check checked={nochillu} onChange={setNochillu}>Plain virama at word ends (ന് rather than ൻ)</Check>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

const ALL_SCRIPTS: Lang[] = ['english', 'devanagari', 'telugu', 'kannada', 'malayalam', 'tamil'];

function fontSample(lang: Lang, many: boolean): string {
  const words = transliterate('brOva bhAramA', lang);
  return many ? words : words + '   ' + swaraSample(lang);
}

function LanguageFontForm({ value, onClose, onApply, footer }: FormProps) {
  const parts = value.split(',').map((x) => x.trim());
  const langOpts: [string, string][] = [['All', 'All languages'], ...LANG_OPTIONS];
  const [lang, setLang] = useState(langOpts.find(([v]) => v.toLowerCase() === (parts[0] || '').toLowerCase())?.[0] || 'All');
  const rest = parts.slice(1).join(',');
  const initial: FontStyle | 'custom' = parseFontStyle(rest) || (rest ? 'custom' : 'serif');
  const [choice, setChoice] = useState<FontStyle | 'custom'>(initial);
  const [custom, setCustom] = useState(initial === 'custom' ? rest : '');
  const one = lang === 'All' ? null : normaliseLang(lang);
  const shown: Lang[] = one ? [one] : ALL_SCRIPTS;
  const apply = () =>
    onApply('LanguageFont: ' + lang + ',' + (choice === 'custom' ? custom.trim() || 'Serif' : FONT_STYLES.find((s) => s.id === choice)!.name));
  return (
    <Modal title="Font" open onClose={onClose} footer={footer(apply)} wide>
      <div className="form-grid">
        <Field id="a-flang" label="Language">
          <Select id="a-flang" value={lang} onChange={setLang} options={langOpts} />
        </Field>
      </div>
      <div className="font-choices" role="radiogroup" aria-label="Font style">
        {FONT_STYLES.map((s) => (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={choice === s.id}
            className={'font-choice' + (choice === s.id ? ' selected' : '')}
            onClick={() => setChoice(s.id)}
          >
            <span className="fc-head">
              <b>{s.label}</b>
              <span className="fc-about">{s.about}</span>
              {choice === s.id && <Icon name="check" />}
            </span>
            <span className={'fc-sample' + (shown.length > 1 ? ' many' : '')}>
              {shown.map((l) => (
                <span key={l} style={{ fontFamily: styleFamilies(s.id, l) + ', var(--font)' }}>
                  {fontSample(l, shown.length > 1)}
                </span>
              ))}
            </span>
          </button>
        ))}
        <div
          role="radio"
          aria-checked={choice === 'custom'}
          tabIndex={0}
          className={'font-choice' + (choice === 'custom' ? ' selected' : '')}
          onClick={() => setChoice('custom')}
          onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && setChoice('custom')}
        >
          <span className="fc-head">
            <b>Installed font</b>
            <span className="fc-about">a font on the reader's own device</span>
            {choice === 'custom' && <Icon name="check" />}
          </span>
          <input
            type="text"
            placeholder="e.g. Latha or Nirmala UI"
            value={custom}
            onFocus={() => setChoice('custom')}
            onChange={(e) => setCustom(e.target.value)}
            aria-label="Installed font name"
          />
        </div>
      </div>
      <p className="hint">The three styles are built in, so the sheet looks the same on every device. An installed font shows only where it is installed.</p>
    </Modal>
  );
}

const HEADING_KINDS = {
  Heading: { title: 'Heading', empty: 'leave empty for a blank line', note: '' },
  Section: { title: 'Section', empty: 'e.g. pallavi', note: 'A section is always bold, with a little space above. ' },
  Text: { title: 'Text line', empty: 'e.g. (repeat pallavi)', note: 'Heading sizes and colours (HeadingPrefs) do not change a text line. ' },
};

function HeadingForm({ kind = 'Heading', value, onClose, onApply, footer }: FormProps & { kind?: keyof typeof HEADING_KINDS }) {
  const K = HEADING_KINDS[kind];
  const h = parseHeading(value || '""');
  const langName = h.lang ? (h.lang.lang === 'iast' ? 'Diacritics' : h.lang.lang === 'devanagari' ? 'Sanskrit' : h.lang.lang.charAt(0).toUpperCase() + h.lang.lang.slice(1)) : '';
  const [v, setV] = useState({ text: h.text, size: h.size ? String(h.size) : '', align: h.align || '', lang: langName, bold: h.bold, italic: h.italic, underline: h.underline });
  const set = <K extends keyof typeof v>(k: K) => (x: (typeof v)[K]) => setV((o) => ({ ...o, [k]: x }));
  const apply = () => {
    const attrs: string[] = [];
    if (h.font) attrs.push(h.font);
    if (v.size) attrs.push(v.size);
    if (v.bold && kind !== 'Section') attrs.push('bold');
    if (v.italic) attrs.push('italic');
    if (v.underline) attrs.push('underline');
    if (v.align) attrs.push(v.align);
    if (v.lang) attrs.push(v.lang.toLowerCase());
    onApply(kind + ': "' + v.text.replace(/"/g, "'") + '"' + (attrs.length ? ',' + attrs.join(',') : ''));
  };
  return (
    <Modal title={K.title} open onClose={onClose} footer={footer(apply)}>
      <div className="form-grid">
        <Field id="a-ht" label="Text">
          <input id="a-ht" type="text" value={v.text} placeholder={K.empty} onChange={(e) => set('text')(e.target.value)} autoFocus />
        </Field>
        <Field id="a-hs" label="Size (pt)">
          <input id="a-hs" type="number" min={6} max={40} value={v.size} placeholder="Default: 10.5" onChange={(e) => set('size')(e.target.value)} />
        </Field>
        <Field id="a-ha" label="Align">
          <Select id="a-ha" value={v.align} onChange={set('align')} options={[['', 'default (left)'], ['left', 'Left'], ['center', 'Center'], ['right', 'Right']]} />
        </Field>
        <Field id="a-hl" label="Language">
          <Select id="a-hl" value={v.lang} onChange={set('lang')} options={[['', 'same as Language:'] as [string, string]].concat(LANG_OPTIONS)} />
        </Field>
        <span />
        <div className="checks">
          {kind === 'Section' ? (
            <label>
              <input type="checkbox" checked disabled /> Bold
            </label>
          ) : (
            <Check checked={v.bold} onChange={set('bold')}>Bold</Check>
          )}
          <Check checked={v.italic} onChange={set('italic')}>Italic</Check>
          <Check checked={v.underline} onChange={set('underline')}>Underline</Check>
        </div>
      </div>
      <p className="hint">{K.note}Inside the text: <code>*bold*</code>, <code>_italic_</code>, <code>[br]</code> for a new line, <code>---</code> for a rule.</p>
    </Modal>
  );
}

// ---- Scale: raga name, ārōhaṇam and avarōhaṇam --------------------------------------

/** Keypad: each group is one swara and its variants. */
const KEYPAD: string[][] = [['s'], ['r1', 'r2', 'r3'], ['g1', 'g2', 'g3'], ['m1', 'm2'], ['p'], ['d1', 'd2', 'd3'], ['n1', 'n2', 'n3']];
type Octave = 'lower' | 'middle' | 'upper';
const OCTAVE_MARK: Record<Octave, string> = { lower: '`', middle: '', upper: "'" };

/** Tokens that are not swaras (so the field can be marked). */
function badSwaras(line: string): string[] {
  return line.split(/\s+/).filter((t) => t && !SWARA_RE.test(t));
}

function ScalePreview({ text }: { text: string }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (el.current) render(parse(text), el.current, { emptyText: 'The scale will show here.' });
  }, [text]);
  return <div ref={el} className="scale-preview" aria-label="Preview" />;
}

/** onApply's second argument: the scale was filled in for them, so OK counts even if they touched nothing. */
function ScaleForm({ value, line, context, onClose, onApply }: { value: string; line: string; context: string; onClose: () => void; onApply: (t: string, filledIn: boolean) => void }) {
  const lines = value.split('\n');
  const find = (re: RegExp) => (lines.find((l) => re.test(l)) || '').replace(/^[^:]*:\s*/, '').trim();
  // the raga's name; names given for other languages (", Kannada nATakuriMji") are kept as they are
  const ragaLine = find(/^\s*raga(m)?\s*:/i);
  const ragaExtras = Object.entries(splitRagaNames(ragaLine).names).map(([l, n]) => ', ' + LANG_WORD[l] + ' ' + n).join('');
  const [raga, setRaga] = useState(splitRagaNames(ragaLine).name);
  const givenAro = find(/^\s*arohana(m)?\s*:/i);
  const givenAva = find(/^\s*avarohana(m)?\s*:/i);
  // a raga with no scale yet starts with the one in the raga list
  const [filled, setFilled] = useState(() => (givenAro || givenAva ? null : scaleOf(raga)));
  const [aro, setAro] = useState(givenAro || (filled?.aro ?? ''));
  const [ava, setAva] = useState(givenAva || (filled?.ava ?? ''));
  const scaleFor = useRef(scaleOf(raga)); // the raga the name field last meant
  const known = useRef([scaleFor.current]); // and every one it has meant
  const [target, setTarget] = useState<'aro' | 'ava'>(/^\s*avarohana/i.test(line) ? 'ava' : 'aro');
  const [octave, setOctave] = useState<Octave>('middle');
  const aroRef = useRef<HTMLInputElement>(null);
  const avaRef = useRef<HTMLInputElement>(null);
  // start in the line the cursor was on (after the dialog has placed its own focus)
  useEffect(() => {
    const t = setTimeout(() => (target === 'aro' ? aroRef : avaRef).current?.focus(), 0);
    return () => clearTimeout(t);
  }, []);

  const output = [raga.trim() && 'Raga: ' + raga.trim() + ragaExtras, aro.trim() && 'Arohana: ' + aro.trim(), ava.trim() && 'Avarohana: ' + ava.trim()].filter(Boolean).join('\n');
  const aroBad = badSwaras(aro);
  const avaBad = badSwaras(ava);
  const ok = !aroBad.length && !avaBad.length;

  const set = target === 'aro' ? setAro : setAva;
  const press = (key: string) => {
    set((v) => (v.trim() ? v.trimEnd() + ' ' : '') + key + OCTAVE_MARK[octave]);
    setOctave('middle');
    (target === 'aro' ? aroRef : avaRef).current?.focus();
  };
  const backspace = () => set((v) => v.trim().split(/\s+/).slice(0, -1).join(' '));
  const reverse = () => {
    setAva(aro.trim().split(/\s+/).filter(Boolean).reverse().join(' '));
    setTarget('ava');
  };
  /** Another raga's name typed: bring its scale too, unless the scale here is their own. */
  const nameDone = () => {
    const was = scaleFor.current;
    const r = scaleOf(raga);
    scaleFor.current = r;
    known.current.push(r);
    if (!r || r.name === was?.name || !((!aro.trim() && !ava.trim()) || known.current.some((k) => k !== r && isScaleOf(k, aro, ava)))) return;
    setFilled(r);
    setAro(r.aro);
    setAva(r.ava);
  };
  const choosePreset = (r: Raga) => {
    scaleFor.current = scaleOf(r.typed);
    known.current.push(scaleFor.current);
    setFilled(null); // the search box says it itself
    setRaga(r.typed);
    setAro(r.aro);
    setAva(r.ava);
  };

  return (
    <Modal
      title="Scale"
      open
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="button" className="primary" disabled={!ok} onClick={() => ok && onApply(output, !!filled)}>OK</button>
        </>
      }
    >
      <div className="form-grid">
        <Field id="a-sc-preset" label="Find a raga">
          <RagaPicker onPick={choosePreset} />
        </Field>
        <Field id="a-sc-raga" label="Raga name">
          <div className="raga-field">
            <input id="a-sc-raga" type="text" value={raga} placeholder="optional, e.g. kAnaDa" onChange={(e) => setRaga(e.target.value)} onBlur={nameDone} />
            {filled && <p className="hint raga-note">Filled in from {filled.name}. Schools differ on some ragas: change the scale below if yours is different.</p>}
          </div>
        </Field>
        <Field id="a-sc-aro" label="Ārōhaṇam">
          <input
            id="a-sc-aro"
            ref={aroRef}
            type="text"
            className={'scale-field' + (target === 'aro' ? ' active' : '')}
            value={aro}
            placeholder="s r2 g3 p d2 s'"
            spellCheck={false}
            autoCapitalize="off"
            onFocus={() => setTarget('aro')}
            onChange={(e) => setAro(e.target.value)}
            aria-invalid={aroBad.length > 0}
          />
        </Field>
        <Field id="a-sc-ava" label="Avarōhaṇam">
          <div className="inline-fields">
            <input
              id="a-sc-ava"
              ref={avaRef}
              type="text"
              className={'scale-field' + (target === 'ava' ? ' active' : '')}
              value={ava}
              placeholder="s' d2 p g3 r2 s"
              spellCheck={false}
              autoCapitalize="off"
              onFocus={() => setTarget('ava')}
              onChange={(e) => setAva(e.target.value)}
              aria-invalid={avaBad.length > 0}
            />
            <button type="button" onClick={reverse} disabled={!aro.trim()} title="Fill the avarōhaṇam with the ārōhaṇam reversed">
              Reverse ārōhaṇam
            </button>
          </div>
        </Field>
      </div>

      <div className="scale-pad" aria-label={'Add a swara to the ' + (target === 'aro' ? 'ārōhaṇam' : 'avarōhaṇam')}>
        <div className="seg" role="radiogroup" aria-label="Octave of the next swara">
          {(['lower', 'middle', 'upper'] as Octave[]).map((o) => (
            <button key={o} type="button" role="radio" aria-checked={octave === o} className={octave === o ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => setOctave(o)}>
              {o === 'lower' ? 'Lower (dot below)' : o === 'upper' ? 'Upper (dot above)' : 'Middle'}
            </button>
          ))}
        </div>
        <div className="scale-keys">
          {KEYPAD.map((group) => (
            <span key={group[0]} className="scale-group">
              {group.map((k) => (
                <button key={k} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => press(k)} aria-label={k + (octave === 'middle' ? '' : ', ' + octave + ' octave')}>
                  {k[0]}
                  {k[1] && <sub>{k[1]}</sub>}
                </button>
              ))}
            </span>
          ))}
          <button type="button" className="scale-back" onMouseDown={(e) => e.preventDefault()} onClick={backspace} aria-label="Remove the last swara" title="Remove the last swara">
            ⌫
          </button>
        </div>
      </div>

      <ScalePreview text={context + '\n' + output} />
      {!ok && <p className="hint error">Not a swara: {[...aroBad, ...avaBad].map((t) => '“' + t + '”').join(', ')}</p>}
      <p className="hint">
        Tap a swara to add it to the highlighted line. Choose <i>Upper</i> or <i>Lower</i> first for a dot above or below; you can also type <code>s'</code> or <code>n2`</code>. The labels and the raga name follow the
        document's Language.
      </p>
    </Modal>
  );
}
