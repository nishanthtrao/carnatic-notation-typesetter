/*
 * Carnatic Music Notation Typesetter — the editor application
 * SPDX-License-Identifier: GPL-2.0-only
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { examples, newSongTemplate, pageRule, parse, type Example, type NotationDoc } from '../engine';
import { NotationEditor, type EditorHandle } from '../components/NotationEditor';
import { Preview } from '../components/Preview';
import { Splitter } from '../components/Splitter';
import { Tour } from '../components/Tour';
import { Toolbar, type Command } from '../components/Toolbar';
import { useToast } from '../components/Toast';
import { IssuesBadge, IssuesList } from '../components/Warnings';
import { Icon } from '../components/Icons';
import { AssistDialog, assistModeFor, SCALE_LINE, type AssistMode, type FormName } from '../dialogs/AssistDialog';
import { useConfirm } from '../dialogs/ConfirmDialog';
import { CopyTextDialog } from '../dialogs/CopyTextDialog';
import { LettersDialog, type LettersContext } from '../dialogs/LettersDialog';
import { lettersContext } from '../lib/letters-context';
import { useInstallPrompt } from '../lib/install';
import { AboutDialog } from '../dialogs/AboutDialog';
import { FeedbackDialog } from '../dialogs/FeedbackDialog';
import { ExamplesDialog } from '../dialogs/ExamplesDialog';
import { scaleEdit } from '../lib/raga-scale';
import { NewSongDialog } from '../dialogs/NewSongDialog';
import { PhotoImportDialog } from '../dialogs/PhotoImportDialog';
import { SettingsDialog } from '../dialogs/SettingsDialog';
import { ShareDialog } from '../dialogs/ShareDialog';
import { HistoryDialog } from '../dialogs/HistoryDialog';
import { shrinkHistory, addSnapshot } from '../lib/history';
import { TAB_ID, holdTabLock, isTabOpen } from '../lib/tab';
import { alignLineAt, alignText, changedRange, isLoneLyricLine, keepCursor } from '../lib/align';
import { desk, inFrame, type DesktopFile } from '../lib/desktop';
import { readShareHash, SharedLinkTooLarge } from '../lib/share';
import { MAX_NOTATION_BYTES, NotNotation, safeFileName, canPickFiles, downloadText, pickFileToOpen, pickFileToSave, readNotationFile, writeFile, type FileHandle } from '../lib/files';
import { KEYS, store } from '../lib/storage';
import { IS_DEV } from '../lib/channel';
import APP_ICON from '../assets/app-icon.png';
import { formReady } from '../lib/feedbackForm';

type DialogName = 'new' | 'examples' | 'share' | 'photo' | 'settings' | 'copy' | 'about' | 'letters' | 'history' | 'feedback' | null;

interface Initial {
  text: string;
  file: { path: string; name: string } | null;
  dirty: boolean;
  message: string;
  /** unsaved work from last time, offered in a bar rather than opened */
  recover?: { text: string; name: string; file: { path: string; name: string } | null } | null;
}

/** A name without the invisible characters that force text direction (they could show it reversed). */
const plainName = (s: string) => s.replace(/[\u202A-\u202E\u2066-\u2069\u200E\u200F]/g, '').trim();

/** Song title for the restore bar. */
const titleOf = (t: string) => plainName(t.match(/^\s*Title\s*:\s*"?([^"\n]*)"?/im)?.[1] || '') || 'Untitled';

/** Decide what the editor starts with (shared link, file, recovered work, draft, example). */
async function loadInitial(): Promise<Initial> {
  holdTabLock();
  if (desk) {
    const st = await desk.startup();
    // A file opened from the system opens; otherwise every window starts the same: a new song.
    if (st.file) return { text: st.file.text, file: st.file, dirty: false, message: 'Opened ' + st.file.name };
    const rec = st.recovered
      ? { text: st.recovered.text, name: st.recovered.name || titleOf(st.recovered.text), file: st.recovered.path ? { path: st.recovered.path, name: st.recovered.name || 'Untitled' } : null }
      : null;
    return { text: newSongTemplate, file: null, dirty: false, message: '', recover: rec };
  }
  let note = '';
  try {
    const shared = await readShareHash();
    if (shared !== null) {
      history.replaceState(null, '', location.pathname + location.search);
      return { text: shared, file: null, dirty: false, message: 'Opened shared notation' };
    }
  } catch (e) {
    // corrupt or oversized link: start as usual and say why
    history.replaceState(null, '', location.pathname + location.search);
    note = e instanceof SharedLinkTooLarge ? e.message : 'Could not read the shared link';
  }
  // Every visit starts the same: a new song. Unsaved work from last time is
  // kept aside and offered in a bar (it is not opened automatically).
  const draft = store.get(KEYS.draft) || '';
  let meta: { dirty?: boolean; tab?: string; path?: string | null } = {};
  try {
    meta = JSON.parse(store.get(KEYS.draftMeta) || '{}');
  } catch {
    /* ignore */
  }
  // Unsaved work of a tab that is still open is that tab's, not "work from last visit"
  if (meta.dirty && draft.trim() && draft !== newSongTemplate && !(await isTabOpen(meta.tab))) {
    store.set(KEYS.recover, draft);
    store.set(KEYS.draftMeta, JSON.stringify({ ...meta, dirty: false })); // it lives in the bar now
  }
  const kept = store.get(KEYS.recover) || '';
  const recover = kept.trim() && kept !== newSongTemplate ? { text: kept, name: titleOf(kept), file: null } : null;
  return { text: newSongTemplate, file: null, dirty: false, message: note, recover };
}

export function App() {
  const [initial, setInitial] = useState<Initial | null>(null);
  useEffect(() => {
    loadInitial().then(setInitial);
  }, []);
  if (!initial) return null;
  return <Editor initial={initial} />;
}

function Editor({ initial }: { initial: Initial }) {
  const toast = useToast();
  const { confirm, element: confirmElement } = useConfirm();
  const editor = useRef<EditorHandle>(null);
  const [lettersCtx, setLettersCtx] = useState<LettersContext | null>(null);
  const installPrompt = useInstallPrompt();
  // Run an editor action once the current dialog has closed (a closing <dialog>
  // moves focus, so the editor must be focused after that, not before).
  const afterClose = useRef<(() => void) | null>(null);
  // An edit made while a window is open can't go into the browser's undo history (the
  // editor can't take focus behind it), so Assist and Scan wait for theirs to close.
  const whenNoDialog = (fn: () => void) => {
    let frames = 0;
    const go = () => (document.querySelector('dialog[open]') && frames++ < 90 ? requestAnimationFrame(go) : fn());
    requestAnimationFrame(go);
  };
  const appRef = useRef<HTMLElement>(null);

  const [text, setText] = useState(initial.text);
  const [doc, setDoc] = useState<NotationDoc>(() => parse(initial.text));
  // the S: line being edited, so the preview can mark and follow it
  const [editLine, setEditLine] = useState<number | null>(null);
  const [autoUpdate, setAutoUpdate] = useState(store.get(KEYS.auto) !== '0');
  // stored sizes and layout are checked (anything odd falls back to the default)
  const storedShare = (key: string, fallback: number) => {
    const v = parseFloat(store.get(key) || '');
    return v >= 18 && v <= 82 ? v : fallback; // the splitter's own range
  };
  const [splitY, setSplitY] = useState(() => storedShare(KEYS.split, 52));
  const [splitX, setSplitX] = useState(() => storedShare(KEYS.splitX, 42));
  // side by side on a wide screen, or a phone or tablet turned on its side (where stacking
  // would leave the text a couple of lines tall); follows the screen until a layout is chosen
  const [chosenLayout, setChosenLayout] = useState<'side' | 'stack' | null>(() => {
    const v = store.get(KEYS.layout);
    return v === 'side' || v === 'stack' ? v : null;
  });
  const wideQuery = '(min-width: 1000px), (min-aspect-ratio: 16/10)';
  const [wide, setWide] = useState(() => typeof matchMedia !== 'function' || matchMedia(wideQuery).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia(wideQuery);
    const on = () => setWide(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  const layout = chosenLayout ?? (wide ? 'side' : 'stack');
  const [view, setView] = useState<'notation' | 'text'>('notation');
  const [issuesOpen, setIssuesOpen] = useState(false);
  const [docState, setDocState] = useState({ name: '', dirty: initial.dirty });
  const [status, setStatus] = useState(initial.message);
  const [dialog, setDialog] = useState<DialogName>(null);
  // the guided tour: offered once on a first visit, and from the Tour button
  const [tour, setTour] = useState(false);
  useEffect(() => {
    if (store.get(KEYS.tour) || desk || location.hash.length > 1) return;
    const t = setTimeout(() => setTour(true), 600);
    return () => clearTimeout(t);
  }, []);
  const closeTour = useCallback(() => {
    setTour(false);
    store.set(KEYS.tour, '1');
  }, []);
  const [assist, setAssist] = useState<AssistMode | null>(null);

  // When a dialog closes, put the cursor back in the editor if that is where the
  // person was typing (a closing <dialog> otherwise leaves focus on the page).
  const lastOutsideFocus = useRef<Element | null>(null);
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target as Element | null;
      if (t && !t.closest('dialog')) lastOutsideFocus.current = t;
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, []);
  const assistWasOpen = useRef(false);
  useEffect(() => {
    if (assist !== null) assistWasOpen.current = true;
    if (dialog !== null || assist !== null) return;
    const fromAssist = assistWasOpen.current;
    assistWasOpen.current = false;
    if (afterClose.current) {
      const run = afterClose.current;
      afterClose.current = null;
      run();
    } else if ((document.activeElement === document.body || !document.activeElement) && (fromAssist || lastOutsideFocus.current?.id === 'input')) {
      editor.current?.focus();
    }
  }, [dialog, assist]);
  const [settingsVersion, setSettingsVersion] = useState(0);
  const [droppedImages, setDroppedImages] = useState<File[] | undefined>(undefined);

  // file state lives in refs so desktop callbacks always see the latest
  const dirty = useRef(initial.dirty);
  const file = useRef(initial.file);
  const textRef = useRef(initial.text);
  const [recover, setRecover] = useState(initial.recover ?? null);
  const recoverTooBig = !!recover && recover.text.length > MAX_NOTATION_BYTES;
  // web: the file Save writes to (Chrome/Edge file pickers)
  const webHandle = useRef<FileHandle | null>(null);

  const say = useCallback((m: string) => {
    setStatus(m);
    if (m) toast(m);
  }, [toast]);

  const displayName = () => {
    if (file.current) return plainName(file.current.name);
    const m = textRef.current.match(/^\s*Title\s*:\s*"?([^"\n]*)"?/im);
    return plainName((m && m[1].trim()) || '') || 'Untitled';
  };

  const shown = useRef({ name: '', dirty: false, path: null as string | null });
  // Keep this tab's draft, unless another open tab has unsaved work there and this one has none
  const warnedUnsaved = useRef(false);
  const keepDraft = useCallback((t?: string) => {
    let owner: { dirty?: boolean; tab?: string } = {};
    try {
      owner = JSON.parse(store.get(KEYS.draftMeta) || '{}');
    } catch {
      /* ignore */
    }
    if (!dirty.current && owner.dirty && owner.tab && owner.tab !== TAB_ID) return;
    const meta = JSON.stringify({ path: file.current?.path ?? null, dirty: dirty.current, tab: TAB_ID });
    const write = () => (t === undefined || store.set(KEYS.draft, t)) && store.set(KEYS.draftMeta, meta);
    // storage full: make room by dropping older versions from History, and try again
    let kept = write();
    while (!kept && shrinkHistory()) kept = write();
    const msg = 'This browser isn’t keeping your changes (its storage is full or blocked). Save to a file to keep them.';
    if (kept) {
      // saving works again: take the warning back, and warn afresh if it fails later
      if (warnedUnsaved.current) setStatus((s) => (s === msg ? 'Your changes are being kept in this browser again' : s));
      warnedUnsaved.current = false;
      return;
    }
    if (warnedUnsaved.current || !dirty.current) return; // said once already, or nothing typed yet
    warnedUnsaved.current = true;
    setStatus(msg);
    toast(msg, { label: 'Save', run: () => commandsRef.current.save() });
  }, [toast]);
  const notifyState = useCallback(() => {
    keepDraft();
    const next = { name: displayName(), dirty: dirty.current, path: file.current?.path ?? null };
    const was = shown.current;
    if (was.name === next.name && was.dirty === next.dirty && was.path === next.path) return;
    shown.current = next;
    setDocState({ name: next.name, dirty: next.dirty });
    desk?.setState(next);
  }, [keepDraft]);

  // ---- parsing (debounced while typing) -----------------------------------------
  // the text the preview was last drawn from (shows whether Update has anything to do)
  const [drawnText, setDrawnText] = useState(initial.text);
  const drawnRef = useRef(drawnText);
  drawnRef.current = drawnText;
  const update = useCallback(() => {
    setDoc(parse(textRef.current));
    setDrawnText(textRef.current);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      // keep the work first, then draw it
      keepDraft(text);
      // version history: one automatic version per few minutes of work
      if (dirty.current) addSnapshot(text, { skip: newSongTemplate, tab: TAB_ID });
      if (desk && dirty.current) desk.saveDraft(text);
      if (autoUpdate) update();
      notifyState(); // the name in the title bar follows the Title line
    }, 300);
    return () => clearTimeout(t);
  }, [text, autoUpdate, update, notifyState, keepDraft]);

  useEffect(() => {
    const name = plainName(doc.title);
    document.title = (IS_DEV ? 'Dev · ' : '') + (name ? name + ' · Carnatic Notation' : 'Carnatic Music Notation Typesetter');
    let el = document.getElementById('pageStyle');
    if (!el) {
      el = document.createElement('style');
      el.id = 'pageStyle';
      document.head.appendChild(el);
    }
    el.textContent = pageRule(doc.page);
  }, [doc]);

  useEffect(() => {
    notifyState();
    if (initial.message) toast(initial.message);
    if (desk) desk.setExamples(examples.map((e) => ({ id: e.id, title: e.title })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onInput = (t: string) => {
    textRef.current = t;
    setText(t);
    if (!dirty.current) {
      dirty.current = true;
      notifyState();
    }
  };

  /** Replace the whole notation (open, example, new song). */
  const setAll = useCallback((t: string, msg: string, f: { path: string; name: string } | null = null, handle: FileHandle | null = null) => {
    // keep what is being replaced in the version history
    addSnapshot(textRef.current, { reason: 'Before replacing', skip: newSongTemplate });
    webHandle.current = handle;
    editor.current?.setValue(t);
    textRef.current = t;
    setText(t);
    file.current = f;
    dirty.current = false;
    keepDraft(t);
    notifyState();
    setDoc(parse(t));
    setDrawnText(t);
    if (msg) say(msg);
  }, [notifyState, keepDraft, say]);

  const confirmReplace = useCallback(async () => {
    if (!dirty.current || !textRef.current.trim()) return true;
    return confirm({ title: 'Replace the current notation?', message: 'Your changes since you last saved will be replaced. A copy stays in History if you need it back.', ok: 'Replace' });
  }, [confirm]);

  // ---- commands -------------------------------------------------------------------
  const save = useCallback(async (saveAs = false): Promise<boolean> => {
    editor.current?.finishLine(); // a raga just typed gets its scale first
    const current = parse(textRef.current);
    if (desk) {
      const r = await desk.saveFile({ text: textRef.current, path: file.current?.path ?? null, saveAs, suggestedName: current.title || 'Untitled' });
      if (!r) return false;
      file.current = r;
      dirty.current = false;
      notifyState();
      addSnapshot(textRef.current, { reason: 'Saved' });
      say('Saved ' + r.name);
      return true;
    }
    const name = safeFileName(current.title);
    if (canPickFiles()) {
      // Chrome/Edge: Save writes back to the same file; the first Save (or Save As) asks where
      try {
        const handle = (!saveAs && webHandle.current) || (await pickFileToSave(name + '.txt'));
        if (!handle) return false;
        await writeFile(handle, textRef.current);
        webHandle.current = handle;
        file.current = { path: '', name: handle.name };
      } catch (e) {
        say('Could not save: ' + (e instanceof Error ? e.message : 'unknown error'));
        return false;
      }
      dirty.current = false;
      notifyState();
      addSnapshot(textRef.current, { reason: 'Saved' });
      say('Saved ' + file.current.name);
      return true;
    }
    const saved = downloadText(name + '.txt', textRef.current);
    dirty.current = false;
    notifyState();
    addSnapshot(textRef.current, { reason: 'Saved' });
    say('Saved ' + saved + ' to your downloads');
    if (inFrame) setDialog('copy');
    return true;
  }, [notifyState, say]);

  const openFileInput = useRef<HTMLInputElement>(null);

  // Align only changes spaces: replace just what changed (one undo step), and keep the
  // cursor on the swara it was on and the text where it was, instead of jumping to the end
  const applyAlign = (before: string, after: string) => {
    const ed = editor.current!;
    const pos = ed.lineInfo().start + ed.lineInfo().col;
    const top = ed.scrollTop;
    const r = changedRange(before, after);
    ed.replaceRange(r.start, r.end, r.text);
    ed.select(keepCursor(before, after, pos));
    ed.scrollTop = top;
  };

  const commands = useMemo(() => {
    const c: Record<string, () => unknown> = {
      new: () => setDialog('new'),
      open: async () => {
        if (!(await confirmReplace())) return;
        if (desk) {
          const f = await desk.openFile();
          if (f) setAll(f.text, 'Opened ' + f.name, f);
        } else if (canPickFiles()) {
          try {
            const f = await pickFileToOpen();
            if (f) setAll(f.text, 'Opened ' + f.name, { path: '', name: f.name }, f.handle);
          } catch (e) {
            say(e instanceof NotNotation ? e.message : 'Could not open: ' + (e instanceof Error ? e.message : 'unknown error'));
          }
        } else openFileInput.current?.click();
      },
      save: () => save(false),
      saveAs: () => save(true),
      assist: () => openAssist(),
      update: () => {
        const changed = textRef.current !== drawnRef.current;
        update();
        say(changed ? 'Notation updated' : 'Notation is already up to date');
      },
      alignLine: () => {
        const ed = editor.current!;
        const before = ed.getValue();
        const after = alignLineAt(before, ed.lineInfo().index);
        if (after === null)
          return say(isLoneLyricLine(before, ed.lineInfo().index) ? 'This L line has no S line right above it to line up with' : 'Put the cursor on an S or L line to align it');
        if (after === before) return say('This line is already aligned');
        applyAlign(before, after);
        say('Lyrics lined up on this line');
      },
      align: () => {
        const before = editor.current!.getValue();
        const after = alignText(before);
        if (after === before) return say('Nothing to align');
        applyAlign(before, after);
        say('Lyrics lined up in the whole song');
      },
      photo: () => {
        setDroppedImages(undefined);
        setDialog('photo');
      },
      examples: () => setDialog('examples'),
      history: () => setDialog('history'),
      tour: () => setTour(true),
      feedback: () => formReady() && setDialog('feedback'),
      about: () => setDialog('about'),
      letters: () => {
        const ed = editor.current;
        if (!ed) return;
        setLettersCtx(lettersContext(ed.getValue(), ed.lineInfo()));
        setDialog('letters');
      },
      share: () => {
        editor.current?.finishLine();
        setDialog('share');
      },
      exportPdf: async () => {
        editor.current?.finishLine();
        update();
        if (!desk) return window.print();
        const base = file.current ? file.current.name.replace(/\.[^.]+$/, '') : parse(textRef.current).title || 'notation';
        const r = await desk.exportPdf({ suggestedName: base });
        if (r) say('Exported ' + r.name);
      },
      print: () => {
        editor.current?.finishLine();
        update();
        if (desk) return desk.print();
        requestAnimationFrame(() => {
          try {
            window.print();
          } catch {
            /* blocked */
          }
          if (inFrame) say('If no print dialog opened, printing is blocked in this preview — use the hosted site');
        });
      },
      saveThenClose: async () => {
        if (await save(false)) desk?.closeWindow();
      },
      discardThenClose: () => {
        dirty.current = false;
        notifyState();
        desk?.closeWindow();
      },
    };
    return c;
  }, [confirmReplace, notifyState, save, say, setAll, update]);

  // Shortcuts anywhere in the window, not only in the text (the desktop app's menu
  // has its own). ⌘N / Ctrl+N is left alone: browsers keep it for a new window.
  useEffect(() => {
    if (desk) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.defaultPrevented) return;
      if (document.querySelector('dialog[open]')) return;
      const k = e.key.toLowerCase();
      const cmd = k === 's' ? (e.shiftKey ? 'saveAs' : 'save') : k === 'o' && !e.shiftKey ? 'open' : k === 'p' && !e.shiftKey ? 'print' : null;
      if (!cmd) return;
      e.preventDefault();
      commands[cmd]();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commands]);

  const commandsRef = useRef(commands);
  commandsRef.current = commands;

  const openExample = useCallback(async (ex: Example) => {
    setDialog(null);
    if (await confirmReplace()) setAll(ex.text, 'Opened “' + ex.title + '”');
  }, [confirmReplace, setAll]);

  // ---- desktop app: menus and files opened from the system ---------------------
  useEffect(() => {
    if (!desk) return;
    desk.onMenu(async (cmd) => {
      if (cmd.startsWith('example:')) {
        const ex = examples.find((x) => x.id === cmd.slice(8));
        if (ex) openExample(ex);
        return;
      }
      commandsRef.current[cmd]?.();
    });
    desk.onOpenFile(async (f: DesktopFile) => {
      if (await confirmReplace()) setAll(f.text, 'Opened ' + f.name, f);
    });
    // registered once; the handlers read the latest state through refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- web: shared links opened while the page is open ----------------------------
  useEffect(() => {
    if (desk) return;
    const onHash = async () => {
      try {
        const t = await readShareHash();
        if (t !== null && (await confirmReplace())) {
          setAll(t, 'Opened shared notation');
          history.replaceState(null, '', location.pathname + location.search);
        }
      } catch (e) {
        history.replaceState(null, '', location.pathname + location.search);
        say(e instanceof SharedLinkTooLarge ? e.message : 'Could not read the shared link');
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [confirmReplace, say, setAll]);

  // ---- drag & drop: notation files open, images go to the photo reader ----------
  useEffect(() => {
    const over = (e: DragEvent) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault();
    };
    const drop = async (e: DragEvent) => {
      const files = Array.from(e.dataTransfer?.files || []);
      if (!files.length) return;
      e.preventDefault();
      // photos and PDFs go to Read Photo; anything else is opened as a song
      const images = files.filter((f) => f.type.startsWith('image/') || f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
      if (images.length) {
        setDroppedImages(images);
        setDialog('photo');
        return;
      }
      const f = files[0];
      if (!(await confirmReplace())) return;
      if (desk) {
        const r = await desk.openDropped(f);
        if ('error' in r) say(r.error);
        else setAll(r.text, 'Opened ' + r.name, r);
        return;
      }
      try {
        setAll(await readNotationFile(f), 'Opened ' + f.name);
      } catch (e) {
        say(e instanceof NotNotation ? e.message : 'Could not open: ' + (e instanceof Error ? e.message : 'unknown error'));
      }
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, [confirmReplace, say, setAll]);

  // ---- photo result ----------------------------------------------------------------
  const usePhotoResult = async (t: string, mode: 'insert' | 'replace') => {
    if (mode === 'replace') {
      if (!(await confirmReplace())) return;
      addSnapshot(textRef.current, { reason: 'Before replacing', skip: newSongTemplate });
      whenNoDialog(() => {
        editor.current!.replaceRange(0, editor.current!.getValue().length, t);
        file.current = null;
        notifyState();
        update();
        say('Notation replaced with the photo reading');
      });
    } else {
      const li = editor.current!.lineInfo();
      const at = li.text.trim() ? li.end : li.start;
      whenNoDialog(() => {
        editor.current!.replaceRange(at, at, (li.text.trim() ? '\n' : '') + t.replace(/\n+$/, '') + '\n');
        update();
        say('Inserted the photo reading');
      });
    }
  };

  // ---- The raga's scale ---------------------------------------------------------------
  /** A Raga: line has been typed or changed: write its arohana and avarohana under it. */
  const onLineDone = (index: number, before: string, earlier: string[]) => {
    const ed = editor.current;
    if (!ed) return;
    const text = ed.getValue();
    const e = scaleEdit(text, index, before, earlier);
    if (!e) return;
    if (e.kind === 'unknown') return toast('“' + e.raga + '” isn’t in the raga list. The arohana and avarohana are still the old raga’s');
    const li = ed.lineInfo();
    const cursor = li.start + li.col;
    const lineStart = (t: string, i: number) => t.split('\n').slice(0, i).reduce((n, l) => n + l.length + 1, 0);
    const top = ed.scrollTop;
    const old = text.slice(e.start, e.end);
    ed.replaceRange(e.start, e.end, e.text);
    // the cursor stays in the words it was in, and the text where it was on screen
    if (cursor <= e.start) ed.select(cursor);
    else if (cursor > e.end || e.kind === 'added') ed.select(cursor + e.text.length - old.length);
    else ed.select(lineStart(ed.getValue(), li.index) + Math.min(li.col, ed.getValue().split('\n')[li.index].length)); // in the scale itself
    ed.scrollTop = top;
    toast(e.kind === 'added' ? 'Added ' + e.raga + '’s arohana and avarohana' : 'Arohana and avarohana changed to ' + e.raga + '’s', {
      label: 'Undo',
      run: () => {
        if (ed.getValue().slice(e.start, e.start + e.text.length) === e.text) ed.replaceRange(e.start, e.start + e.text.length, old);
      },
    });
  };

  // ---- Assist ------------------------------------------------------------------------
  /** Language and font lines in effect at `pos`, so the Scale preview uses the document's script. */
  const languageContext = (text: string, pos: number) =>
    text.slice(0, pos).split('\n').filter((l) => /^\s*(language|languagefont)\s*:/i.test(l)).join('\n');
  function openAssist() {
    const ed = editor.current;
    if (!ed) return;
    const li = ed.lineInfo();
    const mode = assistModeFor(li.text);
    if (mode.kind === 'form' && mode.name === 'Scale') {
      // edit the whole Raga / Arohana / Avarohana group around the cursor
      const text = ed.getValue();
      const all = text.split('\n');
      let first = li.index;
      let last = li.index;
      while (first > 0 && SCALE_LINE.test(all[first - 1])) first--;
      while (last < all.length - 1 && SCALE_LINE.test(all[last + 1])) last++;
      const start = all.slice(0, first).reduce((n, l) => n + l.length + 1, 0);
      const block = all.slice(first, last + 1).join('\n');
      setAssist({ ...mode, value: block, line: li.text, range: [start, start + block.length], context: languageContext(text, start) });
    } else setAssist(mode);
  }
  const applyAssist = (t: string, insert: boolean) => {
    const range = assist && assist.kind === 'form' ? assist.range : undefined;
    setAssist(null);
    const ed = editor.current!;
    const li = ed.lineInfo();
    const [start, end, text] = range ? [range[0], range[1], t] : insert ? [li.end, li.end, '\n' + t] : [li.start, li.end, t];
    // OK without changing anything leaves the line exactly as it was typed
    if (ed.getValue().slice(start, end) === text) return;
    whenNoDialog(() => ed.replaceRange(start, end, text));
  };
  const chooseForm = (name: FormName) => {
    const li = editor.current!.lineInfo();
    if (li.text.trim()) editor.current!.replaceRange(li.end, li.end, '\n');
    setAssist({ kind: 'form', name, value: '', context: languageContext(editor.current!.getValue(), li.start) });
  };

  const lineBlank = !(editor.current?.lineInfo().text.trim());

  return (
    <>
      {/* title bar and the unsaved-work bar float together over the content in glass mode */}
      <div className="top-chrome">
        <header className="titlebar">
          <h1 className="visually-hidden">Carnatic Music Notation Typesetter</h1>
          <div className="tb-doc">
            <button type="button" className="tb-icon-btn" onClick={() => setDialog('about')} title="About this app and its original creator" aria-label="About">
              <img className="tb-icon" src={APP_ICON} alt="" />
            </button>
            <div className="tb-names">
              <div className="tb-title">
                <span className="tb-name">
                  {docState.name || 'Untitled'}
                  {docState.dirty && <span className="tb-edited"> — Edited</span>}
                </span>
                {IS_DEV && <span className="channel-badge" title="The test version, where changes are tried before they reach the main site">Dev</span>}
              </div>
              <div className="tb-sub">Carnatic Notation Typesetter</div>
            </div>
          </div>
          <div className="segmented view-switch" data-tour="view" role="tablist" aria-label="Show">
            <button type="button" role="tab" aria-selected={view === 'notation'} onClick={() => { editor.current?.finishLine(); setView('notation'); }}>Notation</button>
            <button type="button" role="tab" aria-selected={view === 'text'} onClick={() => setView('text')}>Text</button>
          </div>
          <Toolbar desktop={!!desk} onCommand={(c: Command) => {
            if (c === 'assist' || c === 'align' || c === 'alignLine' || c === 'letters') setView('text'); // phones: show the text being edited
            commands[c]?.();
          }} />
          {installPrompt.canInstall && !desk && (
            <button type="button" className="tb-btn install-btn" title="Install as an app: opens from your home screen or dock and works offline" onClick={() => installPrompt.install()}>
              <Icon name="install" />
              <span className="tb-label">Install</span>
            </button>
          )}
          <button
            type="button"
            className="tb-btn layout-toggle"
            title={layout === 'side' ? 'Show the text below the notation' : 'Show the text beside the notation'}
            aria-label="Change layout"
            onClick={() => {
              const next = layout === 'side' ? 'stack' : 'side';
              setChosenLayout(next);
              store.set(KEYS.layout, next);
            }}
          >
            <Icon name={layout === 'side' ? 'stacked' : 'sidebyside'} />
            <span className="tb-label">Layout</span>
          </button>
        </header>

        {recover && (
          <div className="recover-bar" role="status">
            <span>
              {recoverTooBig ? 'Unsaved work from your last visit is too long to open here: ' : 'You have unsaved work from your last visit: '}
              <b>{recover.name}</b>
            </span>
            <button
              type="button"
              className="primary"
              onClick={() => {
                const r = recover;
                if (recoverTooBig) {
                  // it would take minutes to draw: keep it as a file instead
                  downloadText(safeFileName(r.name, 'Unsaved notation') + '.txt', r.text);
                  say('Downloaded your unsaved work as a file');
                  return;
                }
                setRecover(null);
                store.remove(KEYS.recover);
                setAll(r.text, 'Restored your unsaved work', r.file);
                dirty.current = true; // still not saved to a file
                notifyState();
              }}
            >
              {recoverTooBig ? 'Download' : 'Restore'}
            </button>
            <button
              type="button"
              onClick={() => {
                setRecover(null);
                store.remove(KEYS.recover);
              }}
            >
              Discard
            </button>
          </div>
        )}
      </div>
      <Tour open={tour && !dialog} onClose={closeTour} onView={setView} />
      <main
        className={'workspace layout-' + layout + ' view-' + view}
        ref={appRef}
        style={{ ['--split-x' as string]: splitX + '%', ['--split-y' as string]: splitY + '%' }}
      >
        {/* the editor first, so Tab reaches it before the preview's buttons (it is on the left
            beside the notation; below it in the stacked layout, where the grid puts it).
            Always in this order: moving the text box would wipe its undo history */}
        {(() => {
          const panes = [
            <section key="preview" className="preview-pane" data-tour="preview" aria-label="Notation preview">
              <Preview zoomable shown={view === 'notation'} doc={doc} followLine={editLine} landscape={doc.page.orientation === 'landscape'} onJumpToLine={(n) => { setView('text'); setTimeout(() => editor.current?.goToLine(n), 0); }} />
            </section>,
            <Splitter
              key="split"
              orientation={layout === 'side' ? 'vertical' : 'horizontal'}
              value={layout === 'side' ? splitX : splitY}
              container={appRef}
              onChange={(p) => {
                if (layout === 'side') {
                  setSplitX(p);
                  store.set(KEYS.splitX, String(p));
                } else {
                  setSplitY(p);
                  store.set(KEYS.split, String(p));
                }
              }}
            />,
            <section key="editor" className="editor-pane" data-tour="editor" aria-label="Notation input">
              <NotationEditor
                ref={editor}
                initialValue={initial.text}
                issues={doc.warnings}
                onIssue={(w) => toast('Line ' + w.line + ': ' + w.message)}
                onInput={onInput}
                onShortcut={(cmd) => commands[cmd]()}
                onCursorLine={setEditLine}
                onLineDone={onLineDone}
                onPasteRefused={() => say('That’s more text than a song needs, so it wasn’t added')}
                onPasteConverted={({ start, original, converted, scriptName, languageWord }) => {
                  const ed = editor.current!;
                  const lang = lettersContext(ed.getValue(), ed.lineInfo()).lang;
                  const wanted = languageWord.toLowerCase() === 'sanskrit' ? 'devanagari' : languageWord.toLowerCase();
                  const tip = languageWord && lang !== wanted ? ' Add “Language: ' + languageWord + '” above it to print it in ' + scriptName + '.' : '';
                  toast('Converted the pasted ' + (scriptName || 'text') + ' into the typing scheme.' + tip, {
                    label: 'Keep original',
                    run: () => {
                      const now = ed.getValue();
                      if (now.slice(start, start + converted.length) === converted) ed.replaceRange(start, start + converted.length, original);
                    },
                  });
                }}
              />
              <IssuesList list={doc.warnings} open={issuesOpen} onJump={(n) => editor.current?.goToLine(n)} />
              <footer className="pane-foot">
                <IssuesBadge list={doc.warnings} open={issuesOpen} onToggle={() => setIssuesOpen(!issuesOpen)} />
                <span className="status" aria-live="polite">{status}</span>
                {formReady() && (
                  <button type="button" className="credit-link" onClick={() => setDialog('feedback')} title="Send an idea or report a problem">
                    Feedback
                  </button>
                )}
                <button type="button" className="credit-link" onClick={() => setDialog('about')} title="About this app and its original creator">
                  Based on Arun K’s typesetter
                </button>
                {!autoUpdate && (
                  <button
                    type="button"
                    className={'pill' + (text === drawnText ? ' is-current' : '')}
                    title={text === drawnText ? 'The notation matches the text' : 'Redraw the notation from the text (Ctrl+Enter)'}
                    onClick={() => commands.update()}
                  >
                    {text === drawnText ? 'Up to date' : 'Update'}
                  </button>
                )}
                <label className="switch" title="Redraw the notation as you type">
                  <input
                    type="checkbox"
                    role="switch"
                    checked={autoUpdate}
                    onChange={(e) => {
                      setAutoUpdate(e.target.checked);
                      store.set(KEYS.auto, e.target.checked ? '1' : '0');
                      if (e.target.checked) update();
                    }}
                  />
                  <span className="track" aria-hidden="true" />
                  Live
                </label>
              </footer>
            </section>,
          ];
          return [panes[2], panes[1], panes[0]];
        })()}
      </main>

      <input
        ref={openFileInput}
        type="file"
        accept=".txt,.cmnt,.text,text/plain"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            setAll(await readNotationFile(f), 'Opened ' + f.name, { path: '', name: f.name });
          } catch (err) {
            say(err instanceof NotNotation ? err.message : 'Could not open: ' + (err instanceof Error ? err.message : 'unknown error'));
          }
        }}
      />

      <NewSongDialog
        open={dialog === 'new'}
        onClose={() => setDialog(null)}
        onCreate={async (t, line) => {
          setDialog(null);
          if (!(await confirmReplace())) return;
          setAll(t, 'New song started');
          setTimeout(() => editor.current?.goToLine(line), 0);
        }}
      />
      <AboutDialog open={dialog === 'about'} onClose={() => setDialog(null)} onFeedback={formReady() ? () => setDialog('feedback') : undefined} />
      <FeedbackDialog open={dialog === 'feedback'} onClose={() => setDialog(null)} songText={() => textRef.current} />
      {dialog === 'letters' && (
        <LettersDialog
          ctx={lettersCtx}
          onClose={() => {
            afterClose.current = () => editor.current?.focus();
            setDialog(null);
          }}
          onInsert={(code) => {
            afterClose.current = () => {
              editor.current?.focus();
              editor.current?.insertAtCursor(code);
            };
            setDialog(null);
          }}
          onReplaceWord={(text) => {
            const w = lettersCtx?.word;
            afterClose.current = () => {
              editor.current?.focus();
              if (w) editor.current?.replaceRange(w.start, w.end, text);
            };
            setDialog(null);
          }}
        />
      )}
      <HistoryDialog
        open={dialog === 'history'}
        onClose={() => setDialog(null)}
        current={text}
        onRestore={(snap) => {
          if (snap.text.length > MAX_NOTATION_BYTES) {
            // it would take minutes to draw: keep it as a file instead
            setDialog(null);
            downloadText(safeFileName(titleOf(snap.text), 'Earlier version') + '.txt', snap.text);
            say('Downloaded that version as a file');
            return;
          }
          addSnapshot(textRef.current, { reason: 'Before restoring', skip: newSongTemplate });
          afterClose.current = () => {
            const ed = editor.current!;
            ed.replaceRange(0, ed.getValue().length, snap.text); // undoable, like typing
            ed.scrollTop = 0;
            update();
            say('Restored the version from ' + new Date(snap.t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }));
          };
          setDialog(null);
        }}
      />
      <ExamplesDialog open={dialog === 'examples'} onClose={() => setDialog(null)} onPick={openExample} />
      <ShareDialog open={dialog === 'share'} onClose={() => setDialog(null)} text={text} />
      <CopyTextDialog
        open={dialog === 'copy'}
        onClose={() => setDialog(null)}
        text={text}
        message="If no file was downloaded (this preview may block downloads), copy the text below and keep it in a .txt file, or use the hosted site."
      />
      <PhotoImportDialog
        open={dialog === 'photo'}
        onClose={() => setDialog(null)}
        onOpenSettings={() => setDialog('settings')}
        settingsVersion={settingsVersion}
        initialFiles={droppedImages}
        onUse={usePhotoResult}
      />
      <SettingsDialog
        open={dialog === 'settings'}
        onClose={() => setDialog('photo')}
        onSaved={() => setSettingsVersion((v) => v + 1)}
      />
      <AssistDialog mode={assist} onClose={() => setAssist(null)} onApply={applyAssist} onChooseForm={chooseForm} currentLineBlank={lineBlank} />
      {confirmElement}
    </>
  );
}
