import { useEffect, useMemo, useState } from 'react';
import { Modal } from '../components/Modal';
import { Icon } from '../components/Icons';
import { useToast } from '../components/Toast';
import { parse } from '../engine';
import { inFrame } from '../lib/desktop';
import { fileBase, notationPdf, pageImages, shareOrDownload } from '../lib/exportPages';
import { shareUrl } from '../lib/share';
import { Chevron } from './common';

type Kind = 'pdf' | 'images';

export function ShareDialog({ open, onClose, text }: { open: boolean; onClose: () => void; text: string }) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState<{ kind: Kind; text: string } | null>(null);
  const toast = useToast();
  const doc = useMemo(() => (open ? parse(text) : null), [open, text]);
  const canShareFiles = typeof navigator.share === 'function' && typeof navigator.canShare === 'function';
  const canShareLink = typeof navigator.share === 'function';
  const empty = !doc?.blocks.length;
  useEffect(() => {
    if (open) shareUrl(text).then(setUrl);
  }, [open, text]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast('Link copied');
    } catch {
      (document.getElementById('shareUrl') as HTMLInputElement | null)?.select();
      toast('Link selected — copy it');
    }
  };

  const send = async (kind: Kind) => {
    if (!doc || busy) return;
    const base = fileBase(doc);
    const say = (t: string) => setBusy({ kind, text: t });
    const progress = (n: number, of: number) => say(of > 1 ? 'Making page ' + n + ' of ' + of + '…' : 'Making the ' + (kind === 'pdf' ? 'PDF' : 'picture') + '…');
    say('Getting the pages ready…');
    try {
      let files: File[];
      if (kind === 'pdf') {
        files = [new File([await notationPdf(doc, progress)], base + '.pdf', { type: 'application/pdf' })];
      } else {
        const p = await pageImages(doc, progress);
        files = p.images.map((b, i) => new File([b], base + (p.images.length > 1 ? '-' + (i + 1) : '') + '.jpg', { type: 'image/jpeg' }));
      }
      setBusy(null);
      const how = await shareOrDownload(files, doc.title || 'Notation');
      if (how === 'downloaded') toast(files.length > 1 ? 'Saved ' + files.length + ' pictures' : 'Saved ' + files[0].name);
    } catch (e) {
      setBusy(null);
      console.error(e);
      toast('This browser could not make the ' + (kind === 'pdf' ? 'PDF' : 'pictures') + '. Use Print and choose “Save as PDF” instead.');
    }
  };

  const fileRow = (kind: Kind, title: string, about: string) => (
    <li>
      <button type="button" className="list-row" disabled={!!busy || empty} aria-describedby="shareFilesNote" onClick={() => send(kind)}>
        <span className="list-icon" aria-hidden="true">
          <Icon name={kind === 'pdf' ? 'pdf' : 'photo'} />
        </span>
        <span className="list-text">
          <b>{title}</b>
          <span role={busy?.kind === kind ? 'status' : undefined}>{busy?.kind === kind ? busy.text : about}</span>
        </span>
        {busy?.kind === kind ? <span className="list-spinner" aria-hidden="true" /> : <Chevron />}
      </button>
    </li>
  );

  return (
    <Modal title="Share" open={open} onClose={onClose}>
      <section className="share-group" aria-labelledby="shareFilesHead">
        <h3 id="shareFilesHead" className="list-head">{canShareFiles ? 'Send the sheet' : 'Save the sheet'}</h3>
        <ul className="list-group" role="list">
          {fileRow('pdf', 'PDF', 'All the pages in one file')}
          {fileRow('images', 'Pictures', 'One per page, shows right in the chat')}
        </ul>
        <p className="list-footer" id="shareFilesNote">
          {empty
            ? 'Write some notation first.'
            : canShareFiles
              ? 'Opens your share menu, for WhatsApp, email and the rest.'
              : 'Saves to your device, ready to attach in WhatsApp or email.'}
        </p>
      </section>

      <section className="share-group" aria-labelledby="shareLinkHead">
        <h3 id="shareLinkHead" className="list-head">Link</h3>
        <ul className="list-group" role="list">
          <li className="share-link-row">
            <span className="list-icon" aria-hidden="true">
              <Icon name="share" />
            </span>
            <input className="share-url" id="shareUrl" readOnly value={url} aria-label="Link to this notation" onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="text-btn" onClick={copy} disabled={!url}>Copy</button>
          </li>
          {canShareLink && (
            <li>
              <button type="button" className="list-row list-indent" disabled={!url} onClick={() => navigator.share({ title: document.title, url }).catch(() => {})}>
                <span className="list-text">
                  <b className="list-action">Share link…</b>
                </span>
              </button>
            </li>
          )}
        </ul>
        <p className="list-footer">
          Anyone who opens it sees your notation and can edit their own copy. The notation lives in the link itself, so nothing is uploaded.
          {url.length > 8000 && ' This one is very long and some apps may cut it off; a PDF is safer.'}
          {inFrame && ' In this embedded preview the link may not open the editor; links work from the hosted site.'}
        </p>
      </section>
    </Modal>
  );
}
