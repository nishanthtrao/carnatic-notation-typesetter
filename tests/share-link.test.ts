import { describe, expect, test } from 'vitest';
import { readShareHash } from '../src/lib/share';

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');

describe('opening a shared link', () => {
  test('a plain-text link opens its notation', async () => {
    const text = 'Title: "x"\nL: ಸ ರಿ\n';
    expect(await readShareHash('#t=' + b64(new TextEncoder().encode(text)))).toBe(text);
  });
  test('an empty plain-text link is reported, not opened as an empty song', async () => {
    await expect(readShareHash('#t=')).rejects.toThrow();
  });
  test('a damaged plain-text link is reported, not opened as garbage', async () => {
    await expect(readShareHash('#t=' + b64(new Uint8Array([0xff, 0xfe, 0xfd])))).rejects.toThrow();
  });
  test('no link at all is just nothing', async () => {
    expect(await readShareHash('')).toBeNull();
    expect(await readShareHash('#section')).toBeNull();
  });
});
