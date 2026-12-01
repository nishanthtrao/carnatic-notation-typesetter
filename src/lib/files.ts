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

/** Notation is small text; anything bigger is surely something else (and would freeze the page). */
export const MAX_NOTATION_BYTES = 5 * 1024 * 1024;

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
  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = new TextDecoder().decode(bytes);
  if (looksBinary(text)) throw new NotNotation('That file isn’t text, so it can’t be notation');
  return text.includes('\uFFFD') ? decodeLegacy(bytes) ?? text : text;
}

/**
 * Text that isn't valid UTF-8 was most likely saved by an older Windows program
 * (Notepad's "ANSI"): read it as Windows-1252, so "café" doesn't open as "caf�".
 * null when the file really is UTF-8 (with a stray bad byte or two).
 */
export function decodeLegacy(bytes: Uint8Array): string | null {
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return null;
  } catch {
    try {
      return new TextDecoder('windows-1252').decode(bytes);
    } catch {
      return null;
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
