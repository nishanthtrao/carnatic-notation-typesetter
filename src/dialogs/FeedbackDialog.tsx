/*
 * Feedback and suggestions: a short form sent straight to the maintainer's Google
 * Form. No account and no server of our own; only the maintainer can read it.
 * SPDX-License-Identifier: GPL-2.0-only
 */
import { useEffect, useRef, useState } from 'react';
import { Modal } from '../components/Modal';
import { IS_DEV } from '../lib/channel';
import { FEEDBACK_FORM, formReady } from '../lib/feedbackForm';
import { VERSION } from '../lib/version';
import { Check, onRadioKeys } from './common';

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
    : ua.match(/Electron\/(\d+)/) ? ['Desktop app (Electron', ua.match(/Electron\/(\d+)/)![1] + ')']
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

// a pre-filled form link longer than this may be refused, so the link carries less
const MAX_LINK = 7000;

/** Keeps a long text within `max` characters, without splitting an emoji or other paired character. */
function fit(text: string, note: string, max = MAX_FIELD): string {
  if (text.length <= max) return text;
  let cut = max - note.length;
  if (/[\uD800-\uDBFF]/.test(text[cut - 1])) cut--;
  return text.slice(0, cut) + note;
}

const CUT_DETAILS = ' … (cut short: too long to send whole)';
const CUT_SONG = '\n… (the beginning; it was too long to send whole)';

/** The form's answers, keyed by its entry ids; empty answers are left out. */
export function formFields(kind: Kind, summary: string, details: string, song: string | null, replyTo: string, max = MAX_FIELD): URLSearchParams {
  const e = FEEDBACK_FORM.entry;
  const answers: [string, string][] = [
    [e.kind, KINDS.find((x) => x.kind === kind)!.label],
    [e.summary, summary.trim()],
    [e.details, fit(details.trim(), CUT_DETAILS, max)],
    [e.notation, song === null ? '' : fit(song, CUT_SONG, max)],
    [e.replyTo, replyTo.trim()],
    [e.device, aboutThisDevice()],
  ];
  const q = new URLSearchParams();
  for (const [id, value] of answers) if (id && value) q.set('entry.' + id, value);
  return q;
}

const formBase = () => 'https://docs.google.com/forms/d/e/' + FEEDBACK_FORM.id;

/** Sends the answers. Google gives no readable reply to another site, so this
 *  can only tell that the message left; it throws when there is no connection. */
export async function sendFeedback(fields: URLSearchParams): Promise<void> {
  await fetch(formBase() + '/formResponse', { method: 'POST', mode: 'no-cors', body: fields });
}

/** The form itself with the answers filled in: the way to send when sending from here fails.
 *  Long details and notation are shortened, since a very long link may not open. */
export function formLink(kind: Kind, summary: string, details: string, song: string | null, replyTo: string): string {
  // letters outside English take several characters each in a link, so shorten until it fits
  for (let max = MAX_FIELD; ; max = Math.floor(max * 0.7)) {
    const q = formFields(kind, summary, details, song, replyTo, max);
    q.set('usp', 'pp_url');
    const link = formBase() + '/viewform?' + q.toString();
    if (link.length <= MAX_LINK || max < 100) return link;
  }
}

export function FeedbackDialog({ open, onClose, songText }: { open: boolean; onClose: () => void; songText: () => string }) {
  const [kind, setKind] = useState<Kind>('idea');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [withSong, setWithSong] = useState(false);
  const [replyTo, setReplyTo] = useState('');
  const [state, setState] = useState<'writing' | 'sending' | 'sent' | 'failed'>('writing');
  const [fallback, setFallback] = useState('');
  const [badEmail, setBadEmail] = useState(false);
  const sending = useRef(false);
  const doneButton = useRef<HTMLButtonElement>(null);
  // back to the form on closing, so the next open starts there (and its first field takes focus)
  const close = () => {
    onClose();
    setState('writing');
  };
  // after sending, keep focus in the dialog, on the button to press next
  useEffect(() => {
    if (state === 'sent' || state === 'failed') doneButton.current?.focus();
  }, [state]);
  const k = KINDS.find((x) => x.kind === kind)!;
  const send = async () => {
    if (sending.current) return;
    const email = document.getElementById('fb-reply') as HTMLInputElement | null;
    if (state === 'writing' && email && !email.checkValidity()) {
      setBadEmail(true);
      email.focus();
      return;
    }
    const song = withSong ? songText() : null;
    const fields = formFields(kind, summary, details, song, replyTo);
    sending.current = true;
    setState('sending');
    try {
      await sendFeedback(fields);
    } catch {
      setFallback(formLink(kind, summary, details, song, replyTo));
      setState('failed');
      return;
    } finally {
      sending.current = false;
    }
    setState('sent');
    setKind('idea');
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
      onClose={close}
      footer={
        sent ? (
          <button type="button" className="primary" ref={doneButton} onClick={close}>
            Done
          </button>
        ) : state === 'failed' ? (
          <>
            <button type="button" onClick={() => setState('writing')}>
              Back
            </button>
            <button type="button" className="primary" ref={doneButton} onClick={send}>
              Try again
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={close}>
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
        <div className="feedback-sent" role="status">
          <p>
            <b>Thank you. Your message has been sent.</b>
          </p>
          <p className="hint">Every message is read. If you left an email address, you may get a reply there.</p>
        </div>
      ) : state === 'failed' ? (
        <div className="feedback-sent" role="alert">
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
          <div className="form-grid feedback-form">
            <span className="form-label" id="fb-kind">
              Type
            </span>
            <div className="segmented feedback-kind" role="radiogroup" aria-labelledby="fb-kind" onKeyDown={onRadioKeys}>
              {KINDS.map((x) => (
                <button
                  key={x.kind}
                  type="button"
                  role="radio"
                  aria-checked={kind === x.kind}
                  tabIndex={kind === x.kind ? 0 : -1}
                  onClick={() => setKind(x.kind)}
                >
                  {x.label}
                </button>
              ))}
            </div>
            <label htmlFor="fb-summary">Summary</label>
            <input id="fb-summary" type="text" maxLength={120} placeholder={k.summary} value={summary} onChange={(e) => setSummary(e.target.value)} data-autofocus />
            <label htmlFor="fb-details" className="top">
              Details
            </label>
            <textarea id="fb-details" rows={6} placeholder={k.details} value={details} onChange={(e) => setDetails(e.target.value)} />
            <label htmlFor="fb-reply">Your email</label>
            <input
              id="fb-reply"
              type="email"
              autoComplete="email"
              maxLength={200}
              placeholder="Optional, if you’d like a reply"
              value={replyTo}
              aria-invalid={badEmail || undefined}
              aria-describedby={badEmail ? 'fb-reply-error' : undefined}
              onChange={(e) => {
                setReplyTo(e.target.value);
                setBadEmail(false);
              }}
            />
            {badEmail && (
              <>
                <span />
                <p id="fb-reply-error" className="err-text feedback-error">
                  That doesn’t look like an email address. Check it, or leave it empty.
                </p>
              </>
            )}
            <span />
            <div className="checks">
              <Check checked={withSong} onChange={setWithSong}>
                Include the notation I’m working on
              </Check>
            </div>
          </div>
          <p className="hint">
            Your message goes to the typesetter’s maintainer, with these details: {aboutThisDevice()}.
          </p>
        </>
      )}
    </Modal>
  );
}
