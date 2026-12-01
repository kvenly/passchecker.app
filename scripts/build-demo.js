#!/usr/bin/env node
// Builds /try/, the live, clickable Pass Checker app shown on the homepage.
//
// Source: the real app (../pass-checker/index.html, the same file the iOS and
// Android builds ship). The website version is limited to the free regions,
// Washington and British Columbia, so everything in it is real, live data.
// Anything that would buy, restore or register on the web is switched off and
// points to the App Store or Google Play instead.
//
// Usage: node scripts/build-demo.js [path/to/app/index.html]

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const APP_DIR = path.join(process.env.HOME, 'Desktop', 'pass-checker');
const SRC = process.argv[2] || path.join(APP_DIR, 'index.html');
const OUT = path.join(ROOT, 'try');
const APP_STORE = 'https://apps.apple.com/us/app/pass-checker/id6764229547';
const PLAY_STORE = 'https://play.google.com/store/apps/details?id=app.passchecker';

let app = fs.readFileSync(SRC, 'utf8');
const swap = (a, b) => {
  if (!app.includes(a)) throw new Error(`app source changed, not found: ${a.slice(0, 80)}`);
  app = app.replace(a, b);
};

// Head: no indexing (the homepage is the page to rank), start on Washington
// with the disclaimer shown on the homepage instead, and flag the web build.
swap('<head>', `<head>
<meta name="robots" content="noindex">
<script>
window.PC_WEB_DEMO = true;
window.PC_STORE_URL = /android/i.test(navigator.userAgent) ? '${PLAY_STORE}' : '${APP_STORE}';
try {
  localStorage.setItem('disclaimerAccepted', '1');
  var ls = localStorage.getItem('lastState');
  if (ls !== 'WA' && ls !== 'BC') localStorage.setItem('lastState', 'WA');
  localStorage.removeItem('fullAccess');
} catch (e) {}
</script>`);

// No manifest or service worker on the website.
app = app.replace(/<link rel="manifest"[^>]*>\s*/, '');
swap("navigator.serviceWorker.register('/sw.js');", '/* no service worker on the website */');

// Assets live under /try/.
app = app.split('"/icons/').join('"/try/icons/');

// Only the free regions.
swap("const FREE_STATES  = new Set(['WA', 'BC']);", `const FREE_STATES  = new Set(['WA', 'BC']);
STATES.splice(0, STATES.length, ...STATES.filter(s => FREE_STATES.has(s.code)));`);

// Website extras: store links instead of purchases, a picker footer that
// points to the other 30 regions, and a smaller settings panel.
const extras = `<style>
.settings-unlock-section .settings-unlock-btn { white-space: nowrap; }
.demo-more { display: block; margin: 14px 16px 18px; padding: 14px 16px; border: 1px dashed var(--border, #1f2937);
  border-radius: 10px; color: var(--dim, #a1a6b0); font-family: var(--mono, monospace); font-size: 12px;
  letter-spacing: 0.04em; text-decoration: none; text-align: center; }
.demo-more b { color: var(--fg, #f1f3f7); }
</style>
<script>
(function () {
  function toStore() { window.open(window.PC_STORE_URL, '_blank', 'noopener'); }
  window.openPaywall = toStore;
  window.purchaseFullAccess = toStore;
  window.restorePurchases = toStore;

  var unlock = document.querySelector('.settings-unlock-section');
  if (unlock) {
    unlock.querySelector('.settings-heading').textContent = 'Get the app';
    unlock.querySelector('.settings-label').textContent = 'Every pass, on your phone';
    unlock.querySelector('.settings-sublabel').textContent = '30 more states and Alberta, cameras, widgets';
    var b = unlock.querySelector('.settings-unlock-btn');
    b.textContent = 'Download';
  }

  var more = '<a class="demo-more" href="' + window.PC_STORE_URL + '" target="_blank" rel="noopener">' +
    '<b>30 more states and Alberta</b> are in the app &rarr;</a>';
  var mo = new MutationObserver(function () {
    document.querySelectorAll('#state-picker-list').forEach(function (list) {
      if (list.children.length && !list.querySelector('.demo-more')) list.insertAdjacentHTML('beforeend', more);
    });
  });
  mo.observe(document.body, { childList: true, subtree: true });
})();
</script>
</body>`;
const last = app.lastIndexOf('</body>');
app = app.slice(0, last) + extras + app.slice(last + '</body>'.length);

fs.mkdirSync(path.join(OUT, 'icons'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), app);
const iconDir = fs.existsSync(path.join(APP_DIR, 'public', 'icons')) ? path.join(APP_DIR, 'public', 'icons') : path.join(APP_DIR, 'icons');
for (const f of fs.readdirSync(iconDir)) {
  if (/\.(svg|png)$/.test(f) && !/^icon-\d+/.test(f)) fs.copyFileSync(path.join(iconDir, f), path.join(OUT, 'icons', f));
}
console.log(`Built /try/ from ${SRC}`);
