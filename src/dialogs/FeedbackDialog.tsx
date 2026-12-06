/*
 * Feedback and suggestions: a short form sent straight to the maintainer's Google
 * Form. No account and no server of our own; only the maintainer can read it.
 * SPDX-License-Identifier: GPL-2.0-only
 */
import { useEffect, useState } from 'react';
import { Modal } from '../components/Modal';
import { IS_DEV } from '../lib/channel';
import { FEEDBACK_FORM } from '../lib/feedbackForm';
import { VERSION } from '../lib/version';
import { Check } from './common';

export type Kind = 'idea' | 'problem' | 'other';

const KINDS: { kind: Kind; label: string; summary: string; details: string;  }[] = [
  {
    kind: 'idea',
    label: 'An idea',
    summary: 'e.g. Let me set the lyrics size separately',
    details: 'What would you like the typesetter to do, and how would it help you?',
  },
  {
    kind: 'problem',
    label: 'A problem',
    summary: 'e.g. The tala line is missing when I print',
    details: 'What did you do, what did you expect, and what happened instead?',
  },
  { kind: 'other', label: 'Other', summary: 'A short summary', details: 'Your message' },
];

// a long-answer question in Google Forms holds a little under 30,000 characters
const MAX_FIELD = 29000;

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

/** Keeps a long text within what one form answer holds. */
function fit(text: string, note: string): string {
  return text.length <= MAX_FIELD ? text : text.slice(0, MAX_FIELD - note.length) + note;
}

/** The form's answers, keyed by its entry ids; empty answers are left out. */
export function formFields(kind: Kind, summary: string, details: string, song: string | null, replyTo: string): URLSearchParams {
  const e = FEEDBACK_FORM.entry;
  const answers: [string, string][] = [
    [e.kind, KINDS.find((x) => x.kind === kind)!.label],
    [e.summary, summary.trim()],
    [e.details, fit(details.trim(), ' … (cut short: too long to send whole)')],
    [e.notation, song === null ? '' : fit(song, '\n… (the beginning; it was too long to send whole)')],
    [e.replyTo, replyTo.trim()],
    [e.device, aboutThisDevice()],
  ];
  const q = new URLSearchParams();
  for (const [id, value] of answers) if (id && value) q.set('entry.' + id, value);
  return q;
}

export const formReady = () => Boolean(FEEDBACK_FORM.id && FEEDBACK_FORM.entry.summary);
const formBase = () => 'https://docs.google.com/forms/d/e/' + FEEDBACK_FORM.id;

/** Sends the answers. Google gives no readable reply to another site, so this
 *  can only tell that the message left; it throws when there is no connection. */
export async function sendFeedback(fields: URLSearchParams): Promise<void> {
  await fetch(formBase() + '/formResponse', { method: 'POST', mode: 'no-cors', body: fields });
}

/** The form itself with the answers filled in: the way to send when sending from here fails. */
export function formLink(fields: URLSearchParams): string {
  const q = new URLSearchParams(fields);
  q.set('usp', 'pp_url');
  return formBase() + '/viewform?' + q.toString();
}

export function FeedbackDialog({ open, onClose, songText }: { open: boolean; onClose: () => void; songText: () => string }) {
  const [kind, setKind] = useState<Kind>('idea');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [withSong, setWithSong] = useState(false);
  const [replyTo, setReplyTo] = useState('');
  const [state, setState] = useState<'writing' | 'sending' | 'sent' | 'failed'>('writing');
  const [fallback, setFallback] = useState('');
  useEffect(() => {
    if (open) setState('writing');
  }, [open]);
  const k = KINDS.find((x) => x.kind === kind)!;
  const send = async () => {
    const fields = formFields(kind, summary, details, withSong ? songText() : null, replyTo);
    setState('sending');
    try {
      await sendFeedback(fields);
    } catch {
      setFallback(formLink(fields));
      setState('failed');
      return;
    }
    setState('sent');
    setSummary('');
    setDetails('');
    setWithSong(false);
    setReplyTo('');
  };
  const sent = state === 'sent';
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
        ) : state === 'failed' ? (
          <>
            <button type="button" onClick={() => setState('writing')}>
              Back
            </button>
            <button type="button" className="primary" onClick={send}>
              Try again
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="primary" disabled={!summary.trim() || state === 'sending' || !formReady()} onClick={send}>
              {state === 'sending' ? 'Sending…' : 'Send'}
            </button>
          </>
        )
      }
    >
      {sent ? (
        <div className="feedback-sent">
          <p>
            <b>Thank you, your message has been sent.</b>
          </p>
          <p className="hint">Every message is read. If you left an email address, you may get a reply there.</p>
        </div>
      ) : state === 'failed' ? (
        <div className="feedback-sent">
          <p>
            <b>Your message couldn’t be sent.</b> Check that you’re connected to the internet and try again.
          </p>
          <p className="hint">
            Or{' '}
            <a href={fallback} target="_blank" rel="noopener noreferrer">
              open the feedback form
            </a>{' '}
            with your message filled in, and send it from there.
          </p>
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
            <label htmlFor="fb-reply">Your email</label>
            <input
              id="fb-reply"
              type="email"
              autoComplete="email"
              maxLength={200}
              placeholder="Optional, if you’d like a reply"
              value={replyTo}
              onChange={(e) => setReplyTo(e.target.value)}
            />
            <span />
            <div className="checks">
              <Check checked={withSong} onChange={setWithSong}>
                Include the notation I’m working on
              </Check>
            </div>
          </div>
          <p className="hint">
            Sent with it: {aboutThisDevice()}. No account needed. Only the typesetter’s maintainer can read what you send.
          </p>
        </>
      )}
    </Modal>
  );
}
