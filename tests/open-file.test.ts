import { describe, expect, test } from 'vitest';
import { MAX_NOTATION_BYTES, NotNotation, looksBinary, readNotationFile } from '../src/lib/files';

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
