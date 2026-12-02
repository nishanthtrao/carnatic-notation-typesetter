/**
 * The sheet sizes its rows to fit with --cq, 1% of its width, which notation.css sets
 * to 1cqi (a container unit). Safari 15, Chrome 104 and older don't have container
 * units; there every sheet gets --cq in pixels instead, so wide rows still shrink to
 * fit rather than run off the page.
 */
export function startCqFallback(root: ParentNode = document): void {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function' || CSS.supports('width', '1cqi')) return;
  if (typeof ResizeObserver !== 'function' || typeof MutationObserver !== 'function') return;
  const set = (el: HTMLElement, width: number) => el.style.setProperty('--cq', width / 100 + 'px');
  const ro = new ResizeObserver((entries) => {
    for (const e of entries) set(e.target as HTMLElement, e.contentRect.width);
  });
  const seen = new WeakSet<Element>();
  const watch = (node: Node) => {
    if (!(node instanceof Element)) return;
    const sheets = node.matches('.cm-sheet') ? [node] : Array.from(node.querySelectorAll('.cm-sheet'));
    for (const el of sheets) {
      if (seen.has(el)) continue;
      seen.add(el);
      const cs = getComputedStyle(el);
      set(el as HTMLElement, el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
      ro.observe(el);
    }
  };
  new MutationObserver((records) => records.forEach((r) => r.addedNodes.forEach(watch))).observe(root, { childList: true, subtree: true });
  if (root instanceof Element) watch(root);
  else root.querySelectorAll('.cm-sheet').forEach(watch);
}
