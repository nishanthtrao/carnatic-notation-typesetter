/**
 * Liquid Glass, Apple's material for controls that float over content (macOS 26,
 * iOS 26), on the devices it belongs to. A web page can't use Apple's own material,
 * so styles/glass.css draws it with a blur and light edges.
 *
 * It is on for Apple devices (Mac, iPhone, iPad) whose browser can blur what is
 * behind an element, and off whenever Reduce Transparency or Increase Contrast is
 * set, as Apple's own apps do. A page can't tell which macOS or iOS version it is
 * on, so an older Apple system gets the glass look too.
 */
const media = (q: string) => (typeof matchMedia === 'function' ? matchMedia(q) : null);

export function isAppleDevice(): boolean {
  const ua = navigator.userAgent;
  // iPadOS asks for desktop pages, so it reads as a Mac with a touch screen
  return /Macintosh|Mac OS X|iPhone|iPad|iPod/.test(ua);
}

export function glassSupported(): boolean {
  const blur = typeof CSS !== 'undefined' && (CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)'));
  return isAppleDevice() && blur;
}

/** Turn the glass look on or off as the device and its accessibility settings allow, and keep it in step. */
export function startGlass(root: HTMLElement = document.documentElement): void {
  if (!glassSupported()) return;
  const lessTransparency = media('(prefers-reduced-transparency: reduce)');
  const moreContrast = media('(prefers-contrast: more)');
  const apply = () => root.classList.toggle('glass', !lessTransparency?.matches && !moreContrast?.matches);
  apply();
  lessTransparency?.addEventListener?.('change', apply);
  moreContrast?.addEventListener?.('change', apply);

  // content scrolls under the floating toolbar (and the unsaved-work bar below it),
  // so the panes need to know how tall they are together
  const bar = () => document.querySelector<HTMLElement>('.top-chrome') ?? document.querySelector<HTMLElement>('.titlebar');
  const measure = () => {
    const el = bar();
    if (el) root.style.setProperty('--tb-h', el.offsetHeight + 'px');
  };
  const watch = () => {
    const el = bar();
    if (!el) return requestAnimationFrame(watch);
    measure();
    if (typeof ResizeObserver === 'function') new ResizeObserver(measure).observe(el);
  };
  watch();
  // and when a phone is turned, in case the browser reports the toolbar's new height late or not at all
  let late = 0;
  const turned = () => {
    measure();
    clearTimeout(late);
    late = window.setTimeout(measure, 300);
  };
  window.addEventListener('resize', turned);
  window.addEventListener('orientationchange', turned);
}
