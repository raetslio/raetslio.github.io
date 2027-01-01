/* ======================================================================
   Design (hell/dunkel) und Wechsel der Rätselarten
   applyTheme / toggleTheme sowie switchMode für die Grundansichten.
   ====================================================================== */

function systemPrefersDark() {
  return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
}

/* Akzentfarben: Hauptfarbe der Oberfläche (hell / dunkel getrennt, damit der Kontrast stimmt) */
var RS_ACCENTS = {
  'default': { name: 'Blaugrau' },
  green:  { name: 'Grün',    l: ['#3f6e49', '#e4efe6', '#26442d'], d: ['#88be91', '#243628', '#dff0e2'] },
  orange: { name: 'Terrakotta', l: ['#a8573a', '#f5e5de', '#5e2a18'], d: ['#e0a084', '#3e2a22', '#fbe6dc'] },
  violet: { name: 'Violett', l: ['#6a4f8c', '#ece6f3', '#3d2a57'], d: ['#bda6dc', '#342c42', '#efe6fa'] },
  rose:   { name: 'Rosé',    l: ['#a03b52', '#f6e3e8', '#5a1c2b'], d: ['#e49aab', '#3e2430', '#fbe3ea'] },
  teal:   { name: 'Türkis',  l: ['#1f7a7a', '#ddefef', '#0f4747'], d: ['#7cc7c7', '#1f3a3a', '#dff4f4'] }
};
/* Eigene Akzentfarbe: Wert "custom:#rrggbb". Hell/Dunkel-Varianten werden so berechnet, dass der Kontrast stimmt. */
function rsHexToRgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function rsRgbToHex(a) { return '#' + a.map(function (x) { return ('0' + Math.round(x).toString(16)).slice(-2); }).join(''); }
function rsMix(a, b, t) { return a.map(function (v, i) { return v + (b[i] - v) * t; }); }
function rsLum(a) { var f = a.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; }
function rsContrast(a, b) { var x = rsLum(a), y = rsLum(b); if (x < y) { var t = x; x = y; y = t; } return (x + 0.05) / (y + 0.05); }
function rsCustomAccent(hex) {
  var base = rsHexToRgb(hex), W = [255, 255, 255], K = [0, 0, 0], D = [28, 32, 35], i, pl = base, pd = base;
  for (i = 0; i < 25 && rsContrast(pl, W) < 4.5; i++) pl = rsMix(pl, K, 0.08);
  for (i = 0; i < 25 && rsContrast(pd, D) < 4.5; i++) pd = rsMix(pd, W, 0.08);
  return { name: 'Eigene Farbe', l: [rsRgbToHex(pl), rsRgbToHex(rsMix(base, W, 0.88)), rsRgbToHex(rsMix(base, K, 0.65))], d: [rsRgbToHex(pd), rsRgbToHex(rsMix(base, D, 0.78)), rsRgbToHex(rsMix(base, W, 0.85))] };
}
function applyAccent(name) {
  var custom = typeof name === 'string' && /^custom:#[0-9a-fA-F]{6}$/.test(name);
  var key = custom || RS_ACCENTS[name] ? name : 'default';
  if (typeof appState !== 'undefined') appState.accent = key;
  var root = document.documentElement, dark = root.getAttribute('data-theme') === 'dark';
  var vars = ['--primary', '--primary-container', '--on-primary-container', '--focus', '--data-1', '--ws-hl-0'];
  var a = custom ? rsCustomAccent(key.slice(7)) : RS_ACCENTS[key];
  /* Maskottchen-Kärtchen: immer die dunkle (Hell-)Variante der Akzentfarbe, damit weiße Teile sichtbar bleiben */
  if (a.l) root.style.setProperty('--rs-card-bg', a.l[0]); else root.style.removeProperty('--rs-card-bg');
  if (!a.l) { vars.forEach(function (v) { root.style.removeProperty(v); }); }
  else {
    var c = dark ? a.d : a.l;
    root.style.setProperty('--primary', c[0]); root.style.setProperty('--focus', c[0]); root.style.setProperty('--data-1', c[0]); root.style.setProperty('--ws-hl-0', c[0]);
    root.style.setProperty('--primary-container', c[1]); root.style.setProperty('--on-primary-container', c[2]);
  }
  try { if (key === 'default') localStorage.removeItem('rs_accent'); else localStorage.setItem('rs_accent', key); } catch (e) {}
}

function applyTheme(themeName) {
  var mode = (themeName === 'dark' || themeName === 'light') ? themeName : 'system';
  appState.theme = mode;
  var effective = mode === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : mode;
  var root = document.documentElement;
  if (effective === 'dark') {
    root.setAttribute('data-theme', 'dark');
  } else {
    root.removeAttribute('data-theme');
  }
  try { localStorage.setItem('rs_theme', mode); } catch (e) {}
  if (typeof applyAccent === 'function') applyAccent(appState.accent);
  var names = { system: 'Gerät', light: 'Hell', dark: 'Dunkel' };
  var btn = document.getElementById('btn-theme-toggle');
  var sun = document.getElementById('icon-theme-sun');
  var moon = document.getElementById('icon-theme-moon');
  var sys = document.getElementById('icon-theme-system');
  var label = document.getElementById('theme-label');
  if (btn) {
    btn.setAttribute('aria-pressed', mode === 'dark' ? 'true' : 'false');
    btn.title = 'Darstellung: ' + names[mode] + (mode === 'system' ? ' (folgt dem Gerät)' : '') + ' – klicken zum Wechseln';
  }
  if (sun) sun.classList.toggle('hidden', mode !== 'light');
  if (moon) moon.classList.toggle('hidden', mode !== 'dark');
  if (sys) sys.classList.toggle('hidden', mode !== 'system');
  if (label) label.textContent = names[mode];
  /* Kontoseite (Profil & Design) live mitziehen */
  var ab = document.getElementById('acct-theme');
  if (ab) Array.prototype.forEach.call(ab.querySelectorAll('button'), function (b) { var on = b.getAttribute('data-theme-opt') === mode; b.classList.toggle('btn-primary', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  /* Auswahlmenüs (Apple) und Symbole live mitziehen: Konto und Leiste unten */
  Array.prototype.forEach.call(document.querySelectorAll('select[data-theme-select]'), function (se) { se.value = mode; });
  Array.prototype.forEach.call(document.querySelectorAll('#acct-theme-ic [data-ic], .rs-am-ic [data-ic]'), function (x) { x.hidden = x.getAttribute('data-ic') !== mode; });
}

function toggleTheme() {
  var order = ['system', 'light', 'dark'];
  applyTheme(order[(order.indexOf(appState.theme) + 1) % order.length]);
  schedulePersist();
}

if (window.matchMedia) {
  var rsMq = window.matchMedia('(prefers-color-scheme: dark)');
  var rsMqHandler = function () { if (appState.theme === 'system') applyTheme('system'); };
  if (rsMq.addEventListener) rsMq.addEventListener('change', rsMqHandler);
  else if (rsMq.addListener) rsMq.addListener(rsMqHandler);
}

function switchMode(newMode) {
  try { rsApplyLang(); } catch (e) {}
  appState.mode = newMode === 'wortsuche' ? 'wortsuche' : 'sudoku';
  var tabSu = document.getElementById('tab-sudoku');
  var tabWs = document.getElementById('tab-wortsuche');
  var viewSu = document.getElementById('view-sudoku');
  var viewWs = document.getElementById('view-wortsuche');
  if (tabSu) tabSu.setAttribute('aria-selected', appState.mode === 'sudoku' ? 'true' : 'false');
  if (tabWs) tabWs.setAttribute('aria-selected', appState.mode === 'wortsuche' ? 'true' : 'false');
  if (viewSu) viewSu.classList.toggle('hidden', appState.mode !== 'sudoku');
  if (viewWs) viewWs.classList.toggle('hidden', appState.mode !== 'wortsuche');

  updatePrintModalModeUI();
  if (appState.mode === 'wortsuche') {
    renderWsOverlay();
  }
  schedulePersist();
}
