import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { marginShare, pageMm, render, type NotationDoc, type RenderHandle } from '../engine';
import { store } from '../lib/storage';
import { Icon } from './Icons';

const ZOOM_KEY = 'cmnt.v3.zoom';
const MIN = 0.5;
const MAX = 3;
const STEPS = [0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
/** The widest the page is drawn when it fits the window (CSS px), in portrait and in landscape. */
const FIT_MAX = { portrait: 900, landscape: 1240 };
const PX_PER_MM = 96 / 25.4;
const clamp = (z: number) => Math.min(MAX, Math.max(MIN, Math.round(z * 100) / 100));

/** Where to keep still while zooming: a point on the page and where it is on screen. */
interface Anchor {
  fx: number;
  fy: number;
  vx: number;
  vy: number;
}

/**
 * The typeset sheet, with zoom. Rendering is done by the engine directly into
 * the DOM. Zooming scales the page as drawn (the layout stays the same, the
 * way it will print); printing ignores it.
 */
/** The page margins drawn to scale on the screen page. */
const marginVars = (page: NotationDoc['page']) => {
  const m = marginShare(page);
  return { '--pm-top': m.top, '--pm-right': m.right, '--pm-bottom': m.bottom, '--pm-left': m.left };
};

export function Preview({ doc, onJumpToLine, landscape, zoomable, shown = true, followLine = null }: { doc: NotationDoc; onJumpToLine?: (line: number) => void; landscape?: boolean; zoomable?: boolean; shown?: boolean; followLine?: number | null }) {
  const sheet = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const handle = useRef<RenderHandle | null>(null);
  const [zoom, setZoomState] = useState(() => {
    if (!zoomable) return 1;
    const z = parseFloat(store.get(ZOOM_KEY) || '1');
    return Number.isFinite(z) ? clamp(z) : 1;
  });
  const [size, setSize] = useState({ w: 0, h: 0 }); // the page's own size, unzoomed
  const anchor = useRef<Anchor | null>(null);
  // the point of the page being read, in the page's own unscaled pixels: at the middle of the
  // pane across, and just below the toolbar down
  const place = useRef<{ x: number; y: number } | null>(null);
  const pane = useRef({ w: 0, top: 0 }); // the pane that place was seen in: its width and top padding
  const remeasure = useRef(() => {});
  const putAt = useRef({ left: 0, top: 0 }); // where goBack last scrolled to
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  // Redrawing empties the page for a moment to measure the text, which would let the
  // browser clamp the scroll position to the top. Put it back before anything is painted.
  const keepPlace = (redraw: () => void) => {
    const sc = scroller.current;
    const top = sc?.scrollTop ?? 0;
    const left = sc?.scrollLeft ?? 0;
    redraw();
    if (sc && (sc.scrollTop !== top || sc.scrollLeft !== left)) {
      sc.scrollTop = top;
      sc.scrollLeft = left;
    }
  };

  /** How far the point being read is from where it belongs on screen, and the page's scale. */
  const view = () => {
    const sc = scroller.current;
    const pp = paper.current;
    if (!sc || !pp || !sc.clientWidth || !pp.offsetWidth) return null;
    const p = sc.getBoundingClientRect();
    const b = pp.getBoundingClientRect();
    return { sc, scale: b.width / pp.offsetWidth, dx: p.left + sc.clientWidth / 2 - b.left, dy: p.top + pane.current.top - b.top };
  };
  const notePlace = () => {
    const v = view();
    if (v) place.current = { x: v.dx / v.scale, y: v.dy / v.scale };
  };
  const goBack = () => {
    const v = view();
    if (!v || !place.current) return;
    v.sc.scrollLeft += place.current.x * v.scale - v.dx;
    v.sc.scrollTop += place.current.y * v.scale - v.dy;
    putAt.current = { left: v.sc.scrollLeft, top: v.sc.scrollTop };
  };
  // Note the place as the reader scrolls. Not when the browser moved the page because the pane
  // changed size (a phone turned on its side), nor when goBack did: in a pane too wide to
  // scroll, that would forget the place it is trying to keep.
  useEffect(() => {
    const sc = scroller.current;
    if (!sc) return;
    const scrolled = () => {
      if (sc.clientWidth !== pane.current.w) return;
      if (sc.scrollLeft === putAt.current.left && sc.scrollTop === putAt.current.top) return;
      putAt.current = { left: -1, top: -1 };
      notePlace();
    };
    sc.addEventListener('scroll', scrolled, { passive: true });
    return () => sc.removeEventListener('scroll', scrolled);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    const el = sheet.current;
    if (el) keepPlace(() => (handle.current = render(doc, el, { emptyText: 'Type your notation in the text, or open an example.' })));
  }, [doc]);

  // Mark the rows typeset from the S: line being edited, and bring them into
  // view when the cursor moves to another line (not on every keystroke).
  const follow = useRef(followLine);
  follow.current = followLine;
  const followed = useRef<number | null>(null);
  const applyFollow = (scroll: boolean) => {
    const el = sheet.current;
    if (!el) return;
    for (const r of el.querySelectorAll('.cm-row.cm-current')) r.classList.remove('cm-current');
    const n = follow.current;
    if (!n) return;
    const rows = [...el.querySelectorAll<HTMLElement>('.cm-row[data-from]')].filter((r) => +r.dataset.from! <= n && n <= +r.dataset.to!);
    for (const r of rows) r.classList.add('cm-current');
    const sc = scroller.current;
    if (!scroll || !rows.length || !sc || !sc.offsetParent) return; // the preview is hidden (phones, Text view)
    const first = rows[0].getBoundingClientRect();
    const last = rows[rows.length - 1].getBoundingClientRect();
    const view = sc.getBoundingClientRect();
    const margin = 24;
    if (first.top < view.top + margin) sc.scrollBy({ top: first.top - view.top - margin, behavior: 'smooth' });
    else if (last.bottom > view.bottom - margin) sc.scrollBy({ top: Math.min(last.bottom - view.bottom + margin, first.top - view.top - margin), behavior: 'smooth' });
  };
  useLayoutEffect(() => {
    applyFollow(followLine !== followed.current);
    followed.current = followLine;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, followLine]);

  useEffect(() => {
    const el = sheet.current;
    if (!el) return;
    let raf = 0;
    const refit = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() =>
        keepPlace(() => {
          handle.current?.refit();
          applyFollow(false);
        }),
      );
    };
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(refit) : null;
    ro?.observe(el);
    // text is measured for layout, so lay out again once web fonts arrive
    let fontTimer = 0;
    const relayout = () => {
      clearTimeout(fontTimer);
      fontTimer = window.setTimeout(
        () =>
          keepPlace(() => {
            handle.current?.refit(true);
            applyFollow(false);
          }),
        50,
      );
    };
    document.fonts?.ready.then(relayout);
    document.fonts?.addEventListener?.('loadingdone', relayout);
    const beforePrint = () => handle.current?.refit();
    window.addEventListener('beforeprint', beforePrint);
    return () => {
      ro?.disconnect();
      document.fonts?.removeEventListener?.('loadingdone', relayout);
      window.removeEventListener('beforeprint', beforePrint);
    };
  }, []);

  // The page's width when it fits (the pane, up to the page's largest width) and its height.
  // The page is drawn from this, so it must never be left at an old size. It is measured when
  // the pane or page changes size, committed before the next paint, and measured again after
  // the window's own resize and rotation events and a moment later, because phone browsers
  // can report the new size late. When the pane's width changes, the page goes back to the
  // place being read.
  useEffect(() => {
    const sc = scroller.current;
    const pp = paper.current;
    if (!sc || !pp) return;
    const run = (sync: boolean) => {
      if (!sc.clientWidth) return; // hidden (phones, Text view): there is nothing to measure
      const cs = getComputedStyle(sc);
      // read before the page is redrawn, which can change the pane again (the splitter, mid-drag)
      const now = { w: sc.clientWidth, top: parseFloat(cs.paddingTop) };
      const avail = now.w - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const most = landscape ? FIT_MAX.landscape : FIT_MAX.portrait;
      const w = Math.max(200, Math.floor(Math.min(avail, most)));
      const h = pp.offsetHeight;
      const apply = () => setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
      if (sync) flushSync(apply); // not from inside React's own effect, which cannot flush
      else apply();
      const moved = now.w !== pane.current.w || now.top !== pane.current.top;
      pane.current = now;
      if (!place.current) notePlace();
      else if (moved && sync) goBack();
    };
    const measure = () => run(true);
    remeasure.current = measure;
    run(false);
    const timers: number[] = [];
    const again = () => {
      for (const t of timers.splice(0)) clearTimeout(t);
      timers.push(window.setTimeout(measure, 120), window.setTimeout(measure, 500));
    };
    const turned = () => {
      measure();
      again();
    };
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    ro?.observe(sc);
    ro?.observe(pp);
    window.addEventListener('resize', turned);
    window.addEventListener('orientationchange', turned);
    window.visualViewport?.addEventListener('resize', turned);
    return () => {
      ro?.disconnect();
      for (const t of timers) clearTimeout(t);
      window.removeEventListener('resize', turned);
      window.removeEventListener('orientationchange', turned);
      window.visualViewport?.removeEventListener('resize', turned);
    };
  }, [landscape]);
  // back from the Text view on a phone, which may have been turned while the page was hidden
  useEffect(() => {
    if (!shown) return;
    const raf = requestAnimationFrame(() => remeasure.current());
    return () => cancelAnimationFrame(raf);
  }, [shown]);

  const anchorAt = (clientX: number, clientY: number): Anchor | null => {
    const sc = scroller.current;
    const target = zoomRef.current === 1 ? paper.current : box.current;
    if (!sc || !target) return null;
    const b = target.getBoundingClientRect();
    const p = sc.getBoundingClientRect();
    return { fx: (clientX - b.left) / (b.width || 1), fy: (clientY - b.top) / (b.height || 1), vx: clientX - p.left, vy: clientY - p.top };
  };
  const anchorAtCentre = () => {
    const p = scroller.current?.getBoundingClientRect();
    return p ? anchorAt(p.left + p.width / 2, p.top + Math.min(p.height / 2, 200)) : null;
  };

  const setZoom = (z: number, a: Anchor | null = anchorAtCentre()) => {
    const next = clamp(z);
    if (next === zoomRef.current) return;
    anchor.current = a;
    zoomRef.current = next;
    setZoomState(next);
    store.set(ZOOM_KEY, String(next));
  };

  // keep the anchored point where it was on screen
  useLayoutEffect(() => {
    const a = anchor.current;
    const sc = scroller.current;
    const target = zoom === 1 ? paper.current : box.current;
    anchor.current = null;
    if (!a || !sc || !target) return;
    const b = target.getBoundingClientRect();
    const p = sc.getBoundingClientRect();
    sc.scrollLeft += b.left + a.fx * b.width - (p.left + a.vx);
    sc.scrollTop += b.top + a.fy * b.height - (p.top + a.vy);
    notePlace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, size]);

  // ⌘/Ctrl + wheel, and pinch on a trackpad (which arrives as Ctrl + wheel)
  useEffect(() => {
    const sc = scroller.current;
    if (!sc || !zoomable) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      setZoom(zoomRef.current * Math.exp(-Math.max(-120, Math.min(120, dy)) * 0.0022), anchorAt(e.clientX, e.clientY));
    };
    sc.addEventListener('wheel', wheel, { passive: false });
    return () => sc.removeEventListener('wheel', wheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const step = (dir: 1 | -1) => {
    const z = zoomRef.current;
    const next = dir > 0 ? STEPS.find((s) => s > z + 0.001) : [...STEPS].reverse().find((s) => s < z - 0.001);
    setZoom(next ?? (dir > 0 ? MAX : MIN));
  };

  const fit = zoom === 1;
  const ready = size.w > 0;
  // the zoomable page is always drawn at the paper's real width and scaled; others fill their box
  const mm = pageMm(doc.page);
  const pageW = mm.width * PX_PER_MM;
  const scaled = ready && (zoomable || !fit);
  const scale = zoomable ? (size.w / pageW) * zoom : zoom;
  const paperW = zoomable ? pageW : size.w;
  return (
    <>
      <div ref={scroller} className="preview-scroll">
        <div
          ref={box}
          className={'zoom-box' + (scaled ? '' : ' fit')}
          style={scaled ? { width: paperW * scale, height: size.h * scale } : undefined}
        >
          <div
            ref={paper}
            className={'paper' + (landscape ? ' landscape' : '') + (scaled ? ' zoomed' : '')}
            // the page margin, as a share of the page's width, so the screen shows the margin it prints with
            style={{ ...marginVars(doc.page), ...(scaled ? { width: paperW, transform: `scale(${scale})`, ...(zoomable ? { minHeight: mm.height * PX_PER_MM } : {}) } : {}) } as CSSProperties}
          >
            <div
              ref={sheet}
              className="cm-sheet"
              onClick={(e) => {
                const st = (e.target as HTMLElement).closest<HTMLElement>('.cm-staff[data-line]');
                if (!st || window.getSelection()?.toString()) return;
                // the row's own S: line when known, else the first line of its block
                const row = (e.target as HTMLElement).closest<HTMLElement>('.cm-row[data-from]');
                onJumpToLine?.(+(row?.dataset.from ?? st.dataset.line!));
                const lit = row ?? st;
                lit.classList.remove('flash');
                void lit.offsetWidth;
                lit.classList.add('flash');
              }}
            />
          </div>
        </div>
      </div>
      {zoomable && (
        <div className="zoom-pill" data-tour="zoom" role="group" aria-label="Zoom">
          <button type="button" title="Zoom out (⌘/Ctrl + scroll)" aria-label="Zoom out" disabled={zoom <= MIN} onClick={() => step(-1)}>
            <Icon name="zoomout" />
          </button>
          <button type="button" className="zoom-value" title="Back to fit the window" aria-label={'Zoom ' + Math.round(zoom * 100) + '%, reset to fit'} onClick={() => setZoom(1)}>
            {fit ? 'Fit' : Math.round(zoom * 100) + '%'}
          </button>
          <button type="button" title="Zoom in (⌘/Ctrl + scroll)" aria-label="Zoom in" disabled={zoom >= MAX} onClick={() => step(1)}>
            <Icon name="zoomin" />
          </button>
        </div>
      )}
    </>
  );
}
