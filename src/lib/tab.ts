/**
 * Which open page (browser tab or window) this is, so pages of the site open at
 * the same time don't take each other's unsaved work for "work from last visit"
 * or write over it. A page holds a Web Lock named after its id for as long as it
 * is open; any page can ask whether a given id is still held.
 */
export const TAB_ID = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

const lockName = (id: string) => 'cmnt-tab-' + id;

/** Hold this page's lock until it closes. */
export function holdTabLock(): void {
  try {
    void navigator.locks?.request(lockName(TAB_ID), () => new Promise<void>(() => {}));
  } catch {
    /* no Web Locks: other pages just can't tell this one is open */
  }
}

/** Is another page with this id open right now? (false when it can't be told) */
export async function isTabOpen(id: string | undefined): Promise<boolean> {
  if (!id || id === TAB_ID) return false;
  try {
    const state = await navigator.locks?.query();
    return !!state?.held?.some((l) => l.name === lockName(id));
  } catch {
    return false;
  }
}
