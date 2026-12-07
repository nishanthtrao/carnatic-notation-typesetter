import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icons';
import { formReady } from '../lib/feedbackForm';

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
const TOUCH_ONLY = typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;

/** Shortcut hints as this device writes them: ⌘S on Apple, Ctrl+S elsewhere, none without a keyboard. */
export function shortcutHints(title: string, desktop: boolean, mac = IS_MAC, touchOnly = TOUCH_ONLY): string {
  let t = title;
  if (!desktop) t = t.replace(' (⌘N)', ''); // a browser keeps ⌘N / Ctrl+N for a new window
  if (touchOnly) return t.replace(/\s*\([^)]*⌘[^)]*\)/g, '');
  return mac ? t : t.replace(/⇧⌘/g, 'Ctrl+Shift+').replace(/⌘/g, 'Ctrl+');
}

export type Command =
  | 'new' | 'open' | 'save' | 'saveAs' | 'history' | 'assist' | 'letters' | 'update' | 'align' | 'alignLine' | 'photo'
  | 'examples' | 'share' | 'exportPdf' | 'print' | 'tour' | 'feedback';

interface Item {
  cmd: Command | 'help';
  label: string;
  title: string;
  icon: string;
  only?: 'web' | 'desktop';
  prominent?: boolean;
  /** used less often: moves into the More menu when the window is narrow ('phone': only on phones) */
  secondary?: true | 'phone';
  /** only in the More menu (on wide windows it is elsewhere, like Feedback in the status bar) */
  menuOnly?: true;
}

// Grouped like a macOS toolbar: document, editing, reading, output
const GROUPS: Item[][] = [
  [
    { cmd: 'new', label: 'New', title: 'New song (⌘N)', icon: 'new' },
    { cmd: 'open', label: 'Open', title: 'Open a notation file (⌘O)', icon: 'open' },
    { cmd: 'save', label: 'Save', title: 'Save to a file on your device (⌘S; ⇧⌘S to save a copy elsewhere)', icon: 'save' },
    { cmd: 'history', label: 'History', title: 'Earlier versions of this notation, kept in this browser', icon: 'history', secondary: true },
  ],
  [
    { cmd: 'assist', label: 'Assist', title: 'Help with the directive on this line', icon: 'assist' },
    { cmd: 'letters', label: 'Letters', title: 'Similar-sounding letters and how to type them (ര or റ?)', icon: 'letters', secondary: true },
    { cmd: 'alignLine', label: 'Align line', title: 'Line up the lyrics under their swaras on the line you are editing', icon: 'alignLine', secondary: true },
    { cmd: 'align', label: 'Align song', title: 'Line up the lyrics under their swaras in the whole song', icon: 'align', secondary: true },
    { cmd: 'examples', label: 'Examples', title: 'Open an example', icon: 'examples', secondary: true },
  ],
  [{ cmd: 'photo', label: 'Scan', title: 'Read handwritten or printed notation from a photo or PDF', icon: 'scan', prominent: true }],
  [
    { cmd: 'share', label: 'Share', title: 'Send the sheet as a PDF or pictures (WhatsApp, email), or copy a link', icon: 'share', only: 'web' },
    { cmd: 'exportPdf', label: 'PDF', title: 'Export as PDF (⌘E)', icon: 'pdf', only: 'desktop' },
    { cmd: 'print', label: 'Print', title: 'Print (⌘P)', icon: 'print', secondary: 'phone' },
    { cmd: 'tour', label: 'Tour', title: 'A quick guided tour: what each button does', icon: 'tour', secondary: true },
    { cmd: 'help', label: 'Help', title: 'Manual and syntax reference', icon: 'help', secondary: true },
    { cmd: 'feedback', label: 'Feedback', title: 'Send an idea or report a problem', icon: 'feedback', secondary: true, menuOnly: true },
  ],
];

const HELP_URL = 'docs/manual.html';
const shown = (it: Item) => it.cmd !== 'feedback' || formReady();

export function Toolbar({ onCommand, desktop }: { onCommand: (c: Command) => void; desktop: boolean }) {
  const groups = GROUPS.map((g) => g.filter((it) => shown(it) && (!it.only || (it.only === 'desktop') === desktop)).map((it) => ({ ...it, title: shortcutHints(it.title, desktop) })));
  const secondary = groups.flat().filter((it) => it.secondary);
  // on a very narrow screen the buttons scroll sideways: mark the edges that have more past them
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = nav.current;
    if (!el) return;
    const mark = () => {
      el.classList.toggle('more-left', el.scrollLeft > 2);
      el.classList.toggle('more-right', el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
    };
    mark();
    el.addEventListener('scroll', mark, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(mark) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener('scroll', mark);
      ro?.disconnect();
    };
  }, []);
  return (
    <nav className="toolbar" aria-label="Commands" ref={nav}>
      {groups.map((group, gi) => (
        <div key={gi} className={'tb-group' + (group.every((it) => it.secondary) ? ' all-secondary' : '')} role="group">
          {group.filter((it) => !it.menuOnly).map((it) =>
            it.cmd === 'help' ? (
              <a key={it.cmd} data-tour="help" className="tb-btn tb-secondary" href={HELP_URL} target="_blank" rel="noopener" title={it.title} aria-label={it.label}>
                <Icon name={it.icon} />
                <span className="tb-label">{it.label}</span>
              </a>
            ) : (
              <button
                key={it.cmd}
                type="button"
                data-tour={it.cmd}
                className={'tb-btn' + (it.prominent ? ' prominent' : '') + (it.secondary === 'phone' ? ' tb-secondary-phone' : it.secondary ? ' tb-secondary' : '')}
                title={it.title}
                aria-label={it.label}
                onClick={() => onCommand(it.cmd as Command)}
              >
                <Icon name={it.icon} />
                <span className="tb-label">{it.label}</span>
              </button>
            ),
          )}
        </div>
      ))}
      <MoreMenu items={secondary} onCommand={onCommand} />
    </nav>
  );
}

/** "More": the less-used commands, when the window is too narrow to show them all. */
function MoreMenu({ items, onCommand }: { items: Item[]; onCommand: (c: Command) => void }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, right: 0 });
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== 'Escape') return;
        button.current?.focus();
      } else if (menu.current?.contains(e.target as Node) || button.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const away = () => setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    window.addEventListener('resize', away);
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
      window.removeEventListener('resize', away);
    };
  }, [open]);

  const choose = (it: Item) => {
    setOpen(false);
    if (it.cmd === 'help') window.open(HELP_URL, '_blank', 'noopener');
    else onCommand(it.cmd as Command);
  };

  return (
    <div className="tb-group tb-more-group">
      <button
        ref={button}
        type="button"
        data-tour="more"
        className="tb-btn tb-more"
        title="More commands"
        aria-label="More"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          const r = button.current!.getBoundingClientRect();
          setPos({ top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) });
          setOpen(!open);
        }}
      >
        <Icon name="more" />
        <span className="tb-label">More</span>
      </button>
      {/* Rendered on <body>: a parent with backdrop-filter (the glass toolbar)
          would otherwise trap this fixed-position menu inside its capsule. */}
      {open && createPortal(
        <div
          ref={menu}
          className="menu"
          role="menu"
          style={{ top: pos.top, right: pos.right, maxHeight: `calc(100dvh - ${pos.top + 8}px)` }}
          onKeyDown={(e) => {
            // arrow keys move between the items
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
            e.preventDefault();
            const all = [...menu.current!.querySelectorAll<HTMLElement>('[role="menuitem"]')];
            const i = all.indexOf(document.activeElement as HTMLElement);
            all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length]?.focus();
          }}
        >
          {items.map((it) => (
            <button key={it.cmd} type="button" role="menuitem" className={it.secondary === 'phone' ? 'menu-phone' : undefined} onClick={() => choose(it)}>
              <Icon name={it.icon} />
              <span>
                <b>{it.label}</b>
                <small>{it.title}</small>
              </span>
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}
