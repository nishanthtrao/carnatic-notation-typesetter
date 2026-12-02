/*
 * Runs before the app, in the oldest JavaScript there is, so it works in browsers
 * too old for the app itself. Without it they get a blank page and no reason.
 * - A browser that can't read the app's code at all: a message in place of the app.
 * - One that can, but lacks things the app relies on (Chrome 86, Safari 14.0, Firefox 77
 *   and older): a note at the top, as some parts won't work properly.
 * SPDX-License-Identifier: GPL-2.0-only
 */
(function () {
  var UPDATE = 'Please update it, or use a recent Chrome, Edge, Firefox or Safari (Safari 14.1 or later; on an iPhone or iPad, iOS 14.5 or later).';
  var css = window.CSS && CSS.supports;
  var modern = !!(css && CSS.supports('inset', '0') && window.Element && 'replaceChildren' in Element.prototype && window.Promise && Promise.allSettled && String.prototype.replaceAll);
  var shown = false;

  function box(title, text, full) {
    var el = document.createElement('div');
    el.setAttribute('role', 'alert');
    var s = el.style;
    s.font = '15px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    s.color = '#1a1a1a';
    s.background = full ? '#fff' : '#fff4d6';
    s.padding = full ? '48px 24px' : '10px 16px';
    s.maxWidth = full ? '560px' : 'none';
    s.margin = full ? '0 auto' : '0';
    var h = document.createElement('strong');
    h.textContent = title;
    var p = document.createElement('div');
    p.textContent = text;
    el.appendChild(h);
    el.appendChild(p);
    return el;
  }
  function root() {
    return document.getElementById('root');
  }
  function tooOld() {
    var r = root();
    if (shown || !r || r.firstChild) return;
    shown = true;
    r.appendChild(box('This browser is too old for the Carnatic Notation Typesetter.', UPDATE, true));
  }
  // the app's code couldn't be read (a syntax error), so nothing will show
  window.addEventListener('error', function (e) {
    var m = (e && e.message) || '';
    if (/SyntaxError|Unexpected token|Invalid regular expression|expected expression/i.test(m)) setTimeout(tooOld, 0);
  }, true);
  window.addEventListener('load', function () {
    setTimeout(function () {
      if (!modern && root() && root().firstChild && !shown) {
        shown = true;
        document.body.insertBefore(box('This browser is older than the typesetter supports, so some parts may not work.', UPDATE, false), document.body.firstChild);
      } else if (!modern) tooOld();
    }, 1500);
  });
})();
