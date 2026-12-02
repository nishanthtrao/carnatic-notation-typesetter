/*
 * Saving and opening notation files on the person's own device (web).
 * Chrome and Edge offer real file pickers (File System Access API): Save
 * asks where once and then saves over the same file. Other browsers use a
 * download for Save and a file input for Open.
 * SPDX-License-Identifier: GPL-2.0-only
 */
import { inFrame } from './desktop';

interface PickerType {
  description: string;
  accept: Record<string, string[]>;
}
interface Writable {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}
export interface FileHandle {
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<Writable>;
}
interface PickerWindow {
  showOpenFilePicker?: (o: { types: PickerType[]; multiple?: boolean; excludeAcceptAllOption?: boolean }) => Promise<FileHandle[]>;
  showSaveFilePicker?: (o: { types: PickerType[]; suggestedName?: string }) => Promise<FileHandle>;
}

const TYPES: PickerType[] = [{ description: 'Notation (text)', accept: { 'text/plain': ['.txt', '.cmnt'] } }];

/** Real file pickers available (not inside a sandboxed preview frame)? */
export function canPickFiles(): boolean {
  const w = window as unknown as PickerWindow;
  return !inFrame && typeof w.showSaveFilePicker === 'function' && typeof w.showOpenFilePicker === 'function';
}

const cancelled = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

/**
 * A song title made safe as a file name on every system: no characters Windows or
 * macOS refuse, no invisible direction marks, no dots or spaces at the ends, not one
 * of Windows' reserved names (CON, NUL, COM1…), and short enough (100 characters)
 * (and 200 bytes) to stay under the 255-byte limit even in Indian scripts.
 */
export function safeFileName(title: string | undefined, fallback = 'notation'): string {
  let name = (title || '')
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, '')
    // half of a character pair on its own (it can't be written in a file name)
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g, (c) => (c.length === 2 ? c : ''))
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '');
  // at most 100 characters and 200 bytes (Indian scripts take 3 bytes a letter), so a name
  // with its extension stays under the 255-byte limit of every file system
  let short = '';
  for (const ch of name) {
    if (Array.from(short).length >= 100 || new TextEncoder().encode(short + ch).length > 200) break;
    short += ch;
  }
  name = short.replace(/[\s.]+$/, '');
  // names Windows keeps for devices, also before a dot (CON.txt): CON (notation).txt
  name = name.replace(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?=\s*(\.|$))/i, '$1 (notation)');
  return name || fallback;
}

/**
 * The most notation the app takes in at once (a file, a link, a paste): about 10,000
 * lines, 25 times a long varnam. Much more would take minutes to draw.
 */
export const MAX_NOTATION_BYTES = 512 * 1024;

/** A file that can't be notation: too large, or not text. Its message is for the person. */
export class NotNotation extends Error {}

/** Text with NUL bytes, or many characters that are not text, is not a text file. */
export function looksBinary(text: string): boolean {
  const head = text.slice(0, 65536);
  if (!head) return false;
  if (head.includes('\0')) return true;
  let bad = 0;
  for (const ch of head) if (ch === '\uFFFD' || (ch < ' ' && ch !== '\n' && ch !== '\r' && ch !== '\t')) bad++;
  return bad / head.length > 0.1;
}

/** Read a file that should hold notation; throws NotNotation when it can't. */
export async function readNotationFile(file: File): Promise<string> {
  if (file.size > MAX_NOTATION_BYTES) throw new NotNotation('That file is too large to be notation');
  const text = decodeText(new Uint8Array(await file.arrayBuffer()));
  if (looksBinary(text)) throw new NotNotation('That file isn’t text, so it can’t be notation');
  return text;
}

/**
 * A text file's bytes as text, whichever way it was saved:
 * - a byte-order mark says UTF-16 (Notepad's "Unicode") or UTF-8;
 * - otherwise UTF-8, the normal case — even with a stray bad byte, which then shows as �;
 * - only a file with no valid non-English UTF-8 in it at all, and some bytes that
 *   aren't UTF-8, is taken to be from an older Windows program ("ANSI") and read
 *   as Windows-1252, so "café" doesn't open as "caf�".
 */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes); // also drops a UTF-8 byte-order mark
  } catch {
    const text = new TextDecoder().decode(bytes);
    if (/[^\x00-\x7F\uFFFD]/.test(text)) return text; // real UTF-8 (Kannada, Tamil, accents…) with a bad byte
    try {
      return new TextDecoder('windows-1252').decode(bytes);
    } catch {
      return text;
    }
  }
}

/** Ask for a file to open. null if the person cancels. */
export async function pickFileToOpen(): Promise<{ handle: FileHandle; name: string; text: string } | null> {
  try {
    const [handle] = await (window as unknown as PickerWindow).showOpenFilePicker!({ types: TYPES, multiple: false });
    const file = await handle.getFile();
    return { handle, name: file.name, text: await readNotationFile(file) };
  } catch (e) {
    if (cancelled(e)) return null;
    throw e;
  }
}

/** Ask where to save. null if the person cancels. */
export async function pickFileToSave(suggestedName: string): Promise<FileHandle | null> {
  try {
    return await (window as unknown as PickerWindow).showSaveFilePicker!({ types: TYPES, suggestedName });
  } catch (e) {
    if (cancelled(e)) return null;
    throw e;
  }
}

export async function writeFile(handle: FileHandle, text: string): Promise<void> {
  const w = await handle.createWritable(); // asks for permission the first time if needed
  await w.write(text);
  await w.close();
}

/** Browsers without pickers: save by downloading. Returns the file name used. */
export function downloadText(name: string, text: string): string {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
  return name;
}
