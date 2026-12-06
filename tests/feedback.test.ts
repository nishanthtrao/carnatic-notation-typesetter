// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { browserName, formFields, formLink, sendFeedback } from '../src/dialogs/FeedbackDialog';
import { FEEDBACK_FORM } from '../src/lib/feedbackForm';

const saved = structuredClone(FEEDBACK_FORM);
Object.assign(FEEDBACK_FORM, {
  id: 'FORMID',
  entry: { kind: '1', summary: '2', details: '3', notation: '4', replyTo: '5', device: '6' },
});
afterEach(() => vi.restoreAllMocks());

describe('the feedback form', () => {
  test('fills in every answer, with the choice spelt as the form lists it', () => {
    const q = formFields('idea', ' Lyrics size ', 'Let me set it separately', null, 'a@b.c');
    expect(q.get('entry.1')).toBe('An idea');
    expect(q.get('entry.2')).toBe('Lyrics size');
    expect(q.get('entry.3')).toBe('Let me set it separately');
    expect(q.get('entry.5')).toBe('a@b.c');
    expect(q.get('entry.6')).toContain('Version 3.0');
    expect(formFields('problem', 'x', '', null, '').get('entry.1')).toBe('A problem');
    expect(formFields('other', 'x', '', null, '').get('entry.1')).toBe('Other');
  });
  test('the notation and an empty email are left out unless given', () => {
    const q = formFields('problem', 'x', 'y', null, ' ');
    expect(q.has('entry.4')).toBe(false);
    expect(q.has('entry.5')).toBe(false);
    expect(formFields('problem', 'x', 'y', 'S: s r g ||', '').get('entry.4')).toBe('S: s r g ||');
  });
  test('a long song or message is cut to what one answer holds', () => {
    const q = formFields('problem', 'x', 'ಕ'.repeat(40000), 'S: s r g m p d n s ||\n'.repeat(3000), '');
    expect(q.get('entry.4')!.length).toBeLessThanOrEqual(29000);
    expect(q.get('entry.4')).toContain('too long to send whole');
    expect(q.get('entry.3')!.length).toBeLessThanOrEqual(29000);
  });
  test('sends to the form, and the fallback link opens it filled in', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response());
    const q = formFields('idea', 'Hi', '', null, '');
    await sendFeedback(q);
    expect(f.mock.calls[0][0]).toBe('https://docs.google.com/forms/d/e/FORMID/formResponse');
    expect(f.mock.calls[0][1]).toMatchObject({ method: 'POST', mode: 'no-cors' });
    const link = new URL(formLink('idea', 'Hi', '', null, ''));
    expect(link.pathname).toBe('/forms/d/e/FORMID/viewform');
    expect(link.searchParams.get('entry.2')).toBe('Hi');
    expect(link.searchParams.get('entry.1')).toBe('An idea');
  });
  test('the fallback link stays short enough to open, even for a long message', () => {
    const link = formLink('problem', 'x', 'd'.repeat(40000), 'S: s r g m p d n s ||\n'.repeat(3000), '');
    expect(link.length).toBeLessThanOrEqual(7000);
    expect(formLink('problem', 'x', 'ಕ'.repeat(40000), null, '').length).toBeLessThanOrEqual(7000);
    const q = new URL(link).searchParams;
    expect(q.get('entry.3')).toContain('too long to send whole');
    expect(q.get('entry.4')).toContain('too long to send whole');
  });
  test('cutting a long message never splits an emoji', () => {
    const q = formFields('idea', 'x', '🎻'.repeat(20000), null, '');
    const d = q.get('entry.3')!;
    expect(d.length).toBeLessThanOrEqual(29000);
    expect(d).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
  });
  test('names the browser and system briefly', () => {
    expect(browserName('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) carnatic-typesetter/3.0 Chrome/130.0 Electron/33.2.0 Safari/537.36')).toBe('Desktop app (Electron 33) on macOS');
    expect(browserName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36')).toBe('Chrome 131 on Windows');
    expect(browserName('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1')).toBe('Safari 17.0 on iOS');
  });
});
void saved;
