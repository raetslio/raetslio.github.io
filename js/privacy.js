/* Sichtschutz: im Hintergrund nur Logo und Name zeigen */
(function () {
  if (window.__rsPrivacy) return; window.__rsPrivacy = true;
  var el = null;
  /* Immer geschützt (mit Schloss): Login, ato, recovery und Einstellungen > Sicherheit */
  function secure() {
    var box = document.getElementById('acct-atobox');
    return /^\/(login|ato|recovery)(\/|\.html|$)/.test(location.pathname) || !!(box && box.getClientRects().length);
  }
  function show() {
    var locked = secure();
    try { if (!locked && localStorage.getItem('rs-privacy') !== '1') return; } catch (e) { if (!locked) return; }
    if (!el) {
      el = document.createElement('div');
      el.setAttribute('aria-hidden', 'true');
      el.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;font-size:2rem;font-weight:700';
      }
    el.innerHTML = '<div style="display:flex;align-items:center;gap:12px"><img src="/logo-icon.svg" alt="" width="48" height="48"><span>Rätslio</span></div>' +
      (locked ? '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>' : '');
    var cs = getComputedStyle(document.body);
    el.style.background = /rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor) ? 'Canvas' : cs.backgroundColor;
    el.style.color = cs.color;
    document.body.appendChild(el);
  }
  function hide() { if (el) el.remove(); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) show(); else hide(); });
  window.addEventListener('blur', function () { setTimeout(function () { if (!document.hasFocus()) show(); }, 0); });
  window.addEventListener('focus', hide);
  window.addEventListener('pageshow', hide);
  document.addEventListener('pointerdown', hide, true);
})();
