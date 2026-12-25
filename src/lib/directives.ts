/* Directive catalogue for Assist and TAB completion. */
import { listTalas } from '../engine';

export type GroupId = 'song' | 'lines' | 'rhythm' | 'layout' | 'script' | 'look';

/** Assist groups directives by what they are for, in this order. */
export const DIRECTIVE_GROUPS: { id: GroupId; title: string; about: string }[] = [
  { id: 'song', title: 'Song details', about: 'Name, raga, scale and headings' },
  { id: 'lines', title: 'Notation lines', about: 'The swaras and lyrics themselves' },
  { id: 'rhythm', title: 'Tala and speed', about: 'Usually near the top' },
  { id: 'script', title: 'Language and fonts', about: 'Script and lettering style' },
  { id: 'layout', title: 'Lines and pages', about: 'Where lines and pages break' },
  { id: 'look', title: 'Sizes and colours', about: 'Applies from that line onwards' },
];

export interface DirectiveInfo {
  name: string;
  template: string;
  help: string;
  group: GroupId;
}

// Order matters for TAB completion (first match wins: S before SmartLyricMode).
export const DIRECTIVES: DirectiveInfo[] = (
  [
    ['Tala', 'Tala: Adi', 'Tala of the song', 'rhythm'],
    ['Layout', 'Layout: krithi', 'Krithi, varnam or gitam spacing', 'layout'],
    ['DefaultSpeed', 'DefaultSpeed: 1', 'Swaras to a beat: one, two or four', 'rhythm'],
    ['Heading', 'Heading: ""', 'Song name, captions, any text', 'song'],
    ['Arohana', 'Arohana: ', 'The scale, going up', 'song'],
    ['Avarohana', 'Avarohana: ', 'The scale, coming down', 'song'],
    ['Raga', 'Raga: ', 'Raga name, shown with its scale', 'song'],
    ['Composer', 'Composer: ', 'Composer name', 'song'],
    ['S', 'S: ', 'A line of swaras', 'lines'],
    ['L', 'L: ', 'Lyrics for the swaras above', 'lines'],
    ['Language', 'Language: English', 'Script for swaras and lyrics', 'script'],
    ['SmartLyricMode', 'SmartLyricMode', 'Lyrics skip pauses on their own', 'lines'],
    ['Section', 'Section: pallavi', 'A part of the song: pallavi, caraNam…', 'song'],
    ['Text', 'Text: ""', 'A plain line of text, such as a note', 'song'],
    ['Gati', 'Gati: tisra', 'Change the gati (nadai)', 'rhythm'],
    ['AvartanamsPerLine', 'AvartanamsPerLine: 1', 'Tala cycles on each line', 'rhythm'],
    ['SpeedMarks', 'SpeedMarks: above', 'Speed lines above or below', 'rhythm'],
    ['Spacing', 'Spacing: Tight', 'Room between swaras: tight to wide', 'layout'],
    ['Grouping', 'Grouping: Off', 'Gaps between beats inside a bar', 'layout'],
    ['StandardizeNotation', 'StandardizeNotation: On', 'Follow standard notation conventions', 'layout'],
    ['PhraseEnds', 'PhraseEnds: Show,10', 'How phrase ends (p-) look', 'rhythm'],
    ['SwaraPrefs', 'SwaraPrefs: 12', 'Swara size and colour', 'look'],
    ['LyricPrefs', 'LyricPrefs: 12', 'Lyric size and colour', 'look'],
    ['HeadingPrefs', 'HeadingPrefs: 12', 'Heading size and colour', 'look'],
    ['GamakaPrefs', 'GamakaPrefs: 10', 'Gamaka text size and colour', 'look'],
    ['LabelPrefs', 'LabelPrefs: 10', 'Sangati numbers: size, colour, bold', 'look'],
    ['LanguageFont', 'LanguageFont: All,Sans', 'Serif, Sans, Rounded, Handwritten…', 'script'],
    ['Title', 'Title: ""', 'File name and print header', 'song'],
    ['SongBreak', 'SongBreak', 'A gap you can size, then a fresh tala cycle', 'layout'],
    ['LyricGap', 'LyricGap: 4', 'Space between swaras and sahitya', 'layout'],
    ['LineBreak', 'LineBreak', 'New line; the tala keeps counting', 'layout'],
    ['Pagebreak', 'Pagebreak', 'New page when printing', 'layout'],
    ['Orientation', 'Orientation: Portrait,15mm', 'Portrait or landscape, and margins', 'layout'],
    ['SongInfo', 'SongInfo: Composer Center, Raga Center Lines, Tala Center', 'Where the song details sit', 'song'],
  ] as [string, string, string, GroupId][]
).map(([name, template, help, group]) => ({ name, template, help, group }));

/** Names a directive had before, in lower case; they still work. */
const OLD_NAMES: Record<string, string> = { joincommas: 'StandardizeNotation' };

/** The directive with this name, in any case, or with this old name. */
export function directiveNamed(name: string) {
  const key = name.toLowerCase();
  const now = (OLD_NAMES[key] ?? key).toLowerCase();
  return DIRECTIVES.find((d) => d.name.toLowerCase() === now);
}

/** The order directives are shown in within each Assist group. */
export const GROUP_ORDER: string[] = [
  'Title', 'Heading', 'Section', 'Text', 'Raga', 'Arohana', 'Avarohana', 'Composer', 'SongInfo',
  'S', 'L', 'SmartLyricMode',
  'Tala', 'AvartanamsPerLine', 'DefaultSpeed', 'Gati', 'SpeedMarks', 'PhraseEnds',
  'Language', 'LanguageFont',
  'Layout', 'Spacing', 'LyricGap', 'Grouping', 'StandardizeNotation', 'SongBreak', 'LineBreak', 'Pagebreak', 'Orientation',
  'SwaraPrefs', 'LyricPrefs', 'GamakaPrefs', 'LabelPrefs', 'HeadingPrefs',
];

export const NO_VALUE = new Set(['SmartLyricMode', 'SongBreak', 'LineBreak', 'Pagebreak']);

export const LANG_OPTIONS: [string, string][] = [
  ['English', 'English'],
  ['Diacritics', 'English with diacritics'],
  ['Sanskrit', 'Sanskrit'],
  ['Telugu', 'Telugu'],
  ['Kannada', 'Kannada'],
  ['Malayalam', 'Malayalam'],
  ['Tamil', 'Tamil'],
];
export const LAYOUT_OPTIONS: [string, string][] = [
  ['krithi', 'Krithi (default)'],
  ['varnam', 'Varnam'],
  ['gitam', 'Gitam'],
];
export const talaOptions = (): [string, string][] =>
  listTalas()
    .filter((t) => !t.spec.includes(',') && t.spec !== 'Manual')
    .map((t): [string, string] => [t.spec, t.label])
    .concat([['Manual', 'Manual (no tala)']]);

const VALUE_COMPLETIONS: Record<string, () => string[]> = {
  tala: () => listTalas().map((t) => t.spec),
  language: () => LANG_OPTIONS.map(([v]) => v),
  layout: () => ['krithi', 'varnam', 'gitam'],
  gati: () => ['tisra', 'catusra', 'khanda', 'misra', 'sankirna'],
  speedmarks: () => ['above', 'below'],
  phraseends: () => ['Hide', 'Show', 'Handle', 'HandleThick'],
  orientation: () => ['Portrait', 'Landscape', 'Portrait,15mm', 'Portrait,15mm,20mm', 'Landscape,0.5in'],
  spacing: () => ['Tight', 'Normal', 'Wide'],
  grouping: () => ['Off', 'On'],
  standardizenotation: () => ['On', 'Off'],
  joincommas: () => ['On', 'Off'],
  songinfo: () => ['Composer Right, Raga Left Lines, Tala Left', 'Composer Center, Raga Center TwoLines, Tala Center', 'Composer Right, Raga Left OneLine, Tala Right', 'Composer Left, Raga Left Lines, Tala Left, Size 10'],
  avartanamsperline: () => ['1', '2', '3', '4', 'Default'],
  defaultspeed: () => ['0', '1', '2'],
  languagefont: () => ['All', ...LANG_OPTIONS.map(([v]) => v)],
};

/**
 * TAB completion for the text before the cursor on the current line.
 * Returns how many characters to replace and the replacement, or null.
 */
export function complete(before: string): { remove: number; insert: string } | null {
  let m = before.match(/^(\s*)([A-Za-z]+)$/);
  if (m) {
    const word = m[2].toLowerCase();
    const hit = DIRECTIVES.find((d) => d.name.toLowerCase().startsWith(word));
    if (!hit) return null;
    return { remove: m[2].length, insert: hit.name + (NO_VALUE.has(hit.name) ? '' : ': ') };
  }
  m = before.match(/^\s*([A-Za-z]+)\s*:\s*(\S*)$/);
  if (m && VALUE_COMPLETIONS[m[1].toLowerCase()]) {
    const word = m[2].toLowerCase();
    if (!word) return null;
    const hit = VALUE_COMPLETIONS[m[1].toLowerCase()]().find((v) => v.toLowerCase().startsWith(word) && v.toLowerCase() !== word);
    return hit ? { remove: m[2].length, insert: hit } : null;
  }
  return null;
}
