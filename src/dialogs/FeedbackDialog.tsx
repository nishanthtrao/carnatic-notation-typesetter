/*
 * Feedback and suggestions: a short form that opens a new GitHub issue with the
 * message filled in. No server and no account in the app: posting is done on GitHub.
 * SPDX-License-Identifier: GPL-2.0-only
 */
import { useEffect, useState } from 'react';
import { Modal } from '../components/Modal';
import { IS_DEV } from '../lib/channel';
import { VERSION } from '../lib/version';
import { Check } from './common';

export const ISSUES_URL = 'https://github.com/nishanthtrao/carnatic-notation-typesetter/issues/new';

type Kind = 'idea' | 'problem' | 'other';

const KINDS: { kind: Kind; label: string; summary: string; details: string; ghLabel: string }[] = [
  {
    kind: 'idea',
    label: 'An idea',
    summary: 'e.g. Let me set the lyrics size separately',
    details: 'What would you like the typesetter to do, and how would it help you?',
    ghLabel: 'enhancement',
  },
  {
    kind: 'problem',
    label: 'A problem',
    summary: 'e.g. The tala line is missing when I print',
    details: 'What did you do, what did you expect, and what happened instead?',
    ghLabel: 'bug',
  },
  { kind: 'other', label: 'Something else', summary: 'A short summary', details: 'Your message', ghLabel: '' },
];

// GitHub refuses very long new-issue links; leave room for the rest of the message
const MAX_URL = 7500;

/** The browser and system, in a few words: "Chrome 131 on Windows". */
export function browserName(ua = navigator.userAgent): string {
  const os = /iPhone|iPad|iPod/.test(ua)
    ? 'iOS'
    : /Android/.test(ua)
      ? 'Android'
      : /Mac OS X/.test(ua)
        ? 'macOS'
        : /Windows/.test(ua)
          ? 'Windows'
          : /CrOS/.test(ua)
            ? 'ChromeOS'
            : /Linux/.test(ua)
              ? 'Linux'
              : 'another system';
  const m =
    ua.match(/Edg\/(\d+)/) ? ['Edge', ua.match(/Edg\/(\d+)/)![1]]
    : ua.match(/Electron\/(\d+)/) ? ['the desktop app, Electron', ua.match(/Electron\/(\d+)/)![1]]
    : ua.match(/Firefox\/(\d+)/) ? ['Firefox', ua.match(/Firefox\/(\d+)/)![1]]
    : ua.match(/(?:Chrome|CriOS)\/(\d+)/) ? ['Chrome', ua.match(/(?:Chrome|CriOS)\/(\d+)/)![1]]
    : ua.match(/Version\/([\d.]+).*Safari/) ? ['Safari', ua.match(/Version\/([\d.]+).*Safari/)![1]]
    : null;
  return (m ? m[0] + ' ' + m[1] : 'A browser') + ' on ' + os;
}

/** What is sent along with every message, so a problem can be looked into. */
export function aboutThisDevice(): string {
  const installed = typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches;
  return [
    'Version ' + VERSION + (IS_DEV ? ' (dev site)' : ''),
    browserName(),
    window.innerWidth + '×' + window.innerHeight + ' window',
    installed ? 'installed app' : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** The new-issue link: title, body and label filled in. */
export function issueUrl(kind: Kind, summary: string, details: string, song: string | null): string {
  const k = KINDS.find((x) => x.kind === kind)!;
  const prefix = kind === 'idea' ? 'Idea: ' : kind === 'problem' ? 'Problem: ' : '';
  const title = prefix + summary.trim();
  const tail = '\n\n---\n<sub>Sent from the typesetter’s Feedback box · ' + aboutThisDevice() + '</sub>\n';
  const make = (songText: string | null, note = '') => {
    let body = (details.trim() || '_No details given._') + '\n';
    if (songText !== null) body += '\n<details><summary>The notation' + note + '</summary>\n\n~~~~text\n' + songText + '\n~~~~\n</details>\n';
    const q = new URLSearchParams({ title, body: body + tail });
    if (k.ghLabel) q.set('labels', k.ghLabel);
    return ISSUES_URL + '?' + q.toString();
  };
  let url = make(song);
  if (song !== null && url.length > MAX_URL) {
    // too long for a link: keep the beginning of the song
    let n = song.length;
    while (n > 0 && url.length > MAX_URL) {
      n = Math.floor(n * 0.8);
      url = make(song.slice(0, n), ' (the beginning; it was too long to send whole)');
    }
  }
  // a very long message: send its beginning, rather than a link GitHub would refuse
  const full = details;
  for (let n = full.length; url.length > MAX_URL && n > 0; ) {
    n = Math.floor(n * 0.8);
    details = full.slice(0, n) + ' … (cut short: too long to send whole)';
    url = make(null);
  }
  return url;
}

export function FeedbackDialog({ open, onClose, songText }: { open: boolean; onClose: () => void; songText: () => string }) {
  const [kind, setKind] = useState<Kind>('idea');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [withSong, setWithSong] = useState(false);
  const [sent, setSent] = useState(false);
  useEffect(() => {
    if (open) setSent(false);
  }, [open]);
  const k = KINDS.find((x) => x.kind === kind)!;
  const send = () => {
    window.open(issueUrl(kind, summary, details, withSong ? songText() : null), '_blank', 'noopener');
    setSent(true);
    setSummary('');
    setDetails('');
    setWithSong(false);
  };
  return (
    <Modal
      title="Feedback and suggestions"
      open={open}
      onClose={onClose}
      footer={
        sent ? (
          <button type="button" className="primary" onClick={onClose}>
            Done
          </button>
        ) : (
          <>
            <button type="button" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="primary" disabled={!summary.trim()} onClick={send}>
              Continue on GitHub ↗
            </button>
          </>
        )
      }
    >
      {sent ? (
        <div className="feedback-sent">
          <p>
            <b>Thank you.</b> GitHub has opened in a new tab with your message filled in. Check it and press <b>Create</b> there to send it.
          </p>
          <p className="hint">If no tab opened, your browser may have blocked it: allow pop-ups for this site and try again.</p>
        </div>
      ) : (
        <>
          <p className="feedback-intro">Ideas, problems or anything else about the typesetter: every message is read.</p>
          <div className="segmented feedback-kind" role="radiogroup" aria-label="What would you like to send?">
            {KINDS.map((x) => (
              <button key={x.kind} type="button" role="radio" aria-checked={kind === x.kind} onClick={() => setKind(x.kind)}>
                {x.label}
              </button>
            ))}
          </div>
          <div className="form-grid feedback-form">
            <label htmlFor="fb-summary">Summary</label>
            <input id="fb-summary" type="text" maxLength={120} placeholder={k.summary} value={summary} onChange={(e) => setSummary(e.target.value)} autoFocus />
            <label htmlFor="fb-details">Details</label>
            <textarea id="fb-details" rows={6} placeholder={k.details} value={details} onChange={(e) => setDetails(e.target.value)} />
            <span />
            <div className="checks">
              <Check checked={withSong} onChange={setWithSong}>
                Include the notation I’m working on
              </Check>
            </div>
          </div>
          <p className="hint">
            Sent with it: {aboutThisDevice()}. This opens GitHub with your message filled in; posting needs a free GitHub account, and posts
            there can be read by anyone.
          </p>
        </>
      )}
    </Modal>
  );
}
