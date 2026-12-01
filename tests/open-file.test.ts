import { describe, expect, test } from 'vitest';
import { MAX_NOTATION_BYTES, NotNotation, decodeText, looksBinary, readNotationFile } from '../src/lib/files';

describe('opening a file that should be notation', () => {
  test('ordinary notation, with Indian scripts, CRLF and an empty file, opens', async () => {
    for (const text of ['Title: "x"\nS: s r g m ||\n', 'L: ಸ ರಿ ಗ ಮ\r\nL: ச ரி க ம\r\n', '']) {
      expect(await readNotationFile(new File([text], 'song.txt'))).toBe(text);
    }
  });
  test('a file over the limit is refused before it is read', async () => {
    const big = new File([new Uint8Array(MAX_NOTATION_BYTES + 1)], 'huge.txt');
    await expect(readNotationFile(big)).rejects.toThrow(NotNotation);
    await expect(readNotationFile(big)).rejects.toThrow(/too large/);
  });
  test('binary files are refused', async () => {
    const bytes = new Uint8Array(4000).map((_, i) => (i * 7919) % 256);
    await expect(readNotationFile(new File([bytes], 'photo.txt'))).rejects.toThrow(/isn’t text/);
  });
  test('a few odd characters (an old accented file) are still text', () => {
    expect(looksBinary('Title: "caf�"\nS: s r g m ||\n'.repeat(20))).toBe(false);
    expect(looksBinary('a\0b')).toBe(true);
  });
});

describe('old Windows text files', () => {
  test('Windows-1252 / Latin-1 text opens with its accents', async () => {
    const enc = (s: string) => [...new TextEncoder().encode(s)];
    const bytes = new Uint8Array([...enc('Heading: "caf'), 0xe9, ...enc(' na'), 0xef, ...enc('ve"\nS: s r g m ||\n')]);
    expect(await readNotationFile(new File([bytes], 'old.txt'))).toBe('Heading: "café naïve"\nS: s r g m ||\n');
  });
  test('real UTF-8 is left alone', async () => {
    const text = 'Heading: "café ಸ ரி"\n';
    expect(await readNotationFile(new File([text], 'new.txt'))).toBe(text);
    expect(decodeText(new TextEncoder().encode(text))).toBe(text);
  });
  test('a Kannada file with one stray bad byte stays Kannada (only that byte is lost)', () => {
    const kn = 'Title: "ಮೀವಲ್ಲ"\nL: ಸ ರಿ ಗ ಮ\n';
    const bytes = new Uint8Array([...new TextEncoder().encode(kn), 0xff, 0x0a]);
    expect(decodeText(bytes)).toBe(kn + '\uFFFD\n');
  });
  test('UTF-16 files (Notepad "Unicode") open, both byte orders', async () => {
    const text = 'Title: "ತ"\nS: s r g m ||\n';
    const le = new Uint8Array([0xff, 0xfe, ...[...text].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])]);
    const be = new Uint8Array([0xfe, 0xff, ...[...text].flatMap((c) => [c.charCodeAt(0) >> 8, c.charCodeAt(0) & 255])]);
    expect(await readNotationFile(new File([le], 'le.txt'))).toBe(text);
    expect(await readNotationFile(new File([be], 'be.txt'))).toBe(text);
  });
});
