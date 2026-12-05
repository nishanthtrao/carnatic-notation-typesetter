// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { browserName, issueUrl } from '../src/dialogs/FeedbackDialog';

const params = (url: string) => new URL(url).searchParams;

describe('the feedback link', () => {
  test('opens a new issue on the project with the message filled in', () => {
    const url = issueUrl('idea', 'Lyrics size', 'Let me set it separately', null);
    expect(url.startsWith('https://github.com/nishanthtrao/carnatic-notation-typesetter/issues/new?')).toBe(true);
    const q = params(url);
    expect(q.get('title')).toBe('Idea: Lyrics size');
    expect(q.get('body')).toContain('Let me set it separately');
    expect(q.get('body')).toContain('Version 3.0');
    expect(q.get('labels')).toBe('enhancement');
  });
  test('a problem is labelled as a bug, and something else gets no label', () => {
    expect(params(issueUrl('problem', 'x', '', null)).get('labels')).toBe('bug');
    expect(params(issueUrl('other', 'x', '', null)).get('labels')).toBeNull();
    expect(params(issueUrl('other', 'Hello', '', null)).get('title')).toBe('Hello');
  });
  test('the notation goes in only when asked for, in a folded block', () => {
    expect(params(issueUrl('problem', 'x', 'y', null)).get('body')).not.toContain('The notation');
    const body = params(issueUrl('problem', 'x', 'y', 'Title: "s"\nS: s r g ||')).get('body')!;
    expect(body).toContain('<details><summary>The notation</summary>');
    expect(body).toContain('S: s r g ||');
  });
  test('a long song or message is cut so GitHub accepts the link', () => {
    const song = 'S: s r g m p d n s ||\n'.repeat(2000);
    const url = issueUrl('problem', 'x', 'y', song);
    expect(url.length).toBeLessThanOrEqual(7500);
    expect(params(url).get('body')).toContain('the beginning; it was too long to send whole');
    const long = issueUrl('idea', 'x', 'ಸಾ '.repeat(5000), null);
    expect(long.length).toBeLessThanOrEqual(7500);
    expect(params(long).get('body')).toContain('cut short');
  });
  test('names the browser in a few words', () => {
    expect(browserName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36')).toBe('Chrome 131 on Windows');
    expect(browserName('Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1')).toBe('Safari 17.1 on iOS');
    expect(browserName('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0')).toBe('Edge 131 on Windows');
  });
});
