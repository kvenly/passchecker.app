// Free embeddable pass widget.
//
//   /embed/<state>/<slug>/  a small live status card, meant to be shown in an
//                           iframe on someone else's site (noindex)
//   /widget/                the page where a site owner picks a pass, previews
//                           the card and copies the embed code
//
// Only regions read straight from DOT feeds get a widget, so every card on a
// third-party site shows the agency's own data. Called from generate-passes.js.

const fs = require('fs');
const path = require('path');

// Who publishes the data in each direct-feed region, shown on the card.
const AGENCY = {
  WA: 'WSDOT', BC: 'DriveBC', CO: 'CDOT', CA: 'Caltrans', UT: 'UDOT', ID: 'Idaho 511',
  AZ: 'AZ511', NV: 'NDOT', AK: 'Alaska 511', GA: '511GA', AB: '511 Alberta',
  VT: 'New England 511', NH: 'New England 511', ME: 'New England 511',
  OR: 'ODOT TripCheck', MT: '511 Montana', WY: 'WYDOT',
};

// The app's six terminal themes (pass-checker/index.html, :root.terminal*).
// [bg, phosphor, body text, dim, border, open, restricted, closed, glow rgb]
const TERMINAL = {
  'terminal-green': ['#020503', '#66FF66', '#9CFF9C', '#2E8B2E', '#143514', '#6BFF8A', '#FFD23F', '#FF4D6D', '102,255,102'],
  'terminal-amber': ['#0A0400', '#FFB000', '#FFC966', '#7A4F00', '#3C2710', '#FFC04D', '#FFD23F', '#FF6B3D', '255,176,0'],
  'terminal-blue': ['#02060A', '#5BC0EB', '#9DD4F0', '#2E5A7A', '#143040', '#6FD4F0', '#FFD96B', '#FF6B7A', '91,192,235'],
  'terminal-pink': ['#0A0308', '#FF6BA8', '#FFA8C8', '#7A2E50', '#401024', '#FF8FBE', '#FFD8A8', '#FF4D6D', '255,107,168'],
  'terminal-plum': ['#060208', '#C97FF0', '#DBB0F5', '#5E2E7A', '#2E1240', '#D69EF5', '#FFC56B', '#FF6B96', '201,127,240'],
  'terminal-white': ['#0A0A0C', '#FFFFFF', '#D1D1D6', '#6E6E73', '#2C2C2E', '#F5F5F7', '#FFD96B', '#FF6B7A', '255,255,255'],
};
const TERMINAL_CSS = Object.entries(TERMINAL).map(([k, [bg, fg, body, dim, border, g, y, r, glow]]) =>
  `html.${k}{--bg:${bg};--fg:${fg};--dim:${body};--faint:${dim};--border:${border};--green:${g};--yellow:${y};--red:${r};--glow:${glow}}`).join('\n') + `
html.terminal{--sans:var(--mono)}
html.terminal a.card{position:relative;border-radius:0;font-family:var(--mono);text-shadow:0 0 1px rgba(var(--glow),.45),0 0 8px rgba(var(--glow),.15)}
html.terminal a.card::before{content:'';position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(to bottom,transparent 0,transparent 2px,rgba(0,0,0,.18) 3px,rgba(0,0,0,.18) 3px)}
html.terminal a.card::after{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse 100% 90% at 50% 50%,transparent 60%,rgba(0,0,0,.5) 100%)}
html.terminal .status{font-weight:700;letter-spacing:0}
html.terminal .status::before{content:'> '}
html.terminal .status.loading::before{content:''}
html.terminal .live i{border-radius:0}
html.terminal .foot span:last-child{color:var(--fg)}`;

// Plain: the default style in the builder. Neutral enough to sit on any site:
// system font, grey text, color only on the status word.
const PLAIN_CSS = `
html.plain{--bg:#ffffff;--fg:#111827;--dim:#4b5563;--faint:#6b7280;--border:#e5e7eb;--green:#15803d;--yellow:#a16207;--red:#b91c1c}
html.plain-dark{--bg:#15171b;--fg:#f3f4f6;--dim:#a1a1aa;--faint:#8b8b93;--border:#2c3038;--green:#4ade80;--yellow:#facc15;--red:#f87171}
html.plain a.card{border-radius:8px;gap:6px}
html.plain .top{font-family:var(--sans);font-size:13px;letter-spacing:0;text-transform:none}
html.plain .name b{font-weight:600}
html.plain .live{font-size:12px}
html.plain .status{font-size:26px;font-weight:800;letter-spacing:-.01em}
html.plain .status.loading{font-size:16px}
html.plain .live.on i{animation:none}
html.plain .foot{font-family:var(--sans);font-size:11px;letter-spacing:0;text-transform:none}
html.plain .foot span:last-child{color:var(--faint);font-weight:500}`;

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function embedPage({ SITE, API, code, passName, label, routeOf, slug }) {
  const name = label;
  const route = routeOf(name);
  const short = name.replace(route || '', '').trim();
  const pageUrl = `${SITE}/passes/${code.toLowerCase()}/${slug}/?utm_source=embed&utm_medium=widget`;
  const agency = AGENCY[code];
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex">
<title>${esc(short)} live status | Pass Checker</title>
<link rel="canonical" href="${SITE}/passes/${code.toLowerCase()}/${slug}/">
<style>
*{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#0f0f10;--fg:#f1f3f7;--dim:#a1a6b0;--faint:#4b5563;--border:#1f2937;--green:#22c55e;--yellow:#eab308;--red:#ef4444;--mono:'Courier New',monospace;--sans:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}
html.light{--bg:#ffffff;--fg:#111827;--dim:#4b5563;--faint:#9ca3af;--border:#e5e7eb;--green:#16a34a;--yellow:#a16207;--red:#dc2626}
html,body{height:100%;background:transparent}
a.card{display:flex;flex-direction:column;gap:8px;height:100%;min-height:150px;padding:14px 16px 12px;background:var(--bg);color:var(--fg);border:1px solid var(--border);border-radius:12px;font-family:var(--sans);text-decoration:none;overflow:hidden}
.top{display:flex;align-items:center;justify-content:space-between;gap:10px;font-family:var(--mono);font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--dim)}
.name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.name b{color:var(--fg);font-weight:700}
.live{display:inline-flex;align-items:center;gap:6px;flex-shrink:0}
.live i{width:7px;height:7px;border-radius:50%;background:var(--faint)}
.live.on i{background:var(--green);animation:p 2s infinite}
@keyframes p{50%{opacity:.35}}
.status{font-size:34px;font-weight:900;letter-spacing:-.02em;line-height:1;color:var(--dim)}
.status.open{color:var(--green)}.status.restricted{color:var(--yellow)}.status.closed{color:var(--red)}
.status.loading{font-size:18px;font-weight:500}
.note{font-size:13px;line-height:1.35;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex-shrink:0}
.note:empty{display:none}
.meta{display:flex;gap:18px;flex-wrap:wrap;font-size:13px;color:var(--dim);margin-top:auto}
.meta b{color:var(--fg);font-weight:700}
.foot{display:flex;justify-content:space-between;gap:10px;font-family:var(--mono);font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--faint);border-top:1px solid var(--border);padding-top:8px}
.foot span:last-child{color:var(--green);font-weight:700;white-space:nowrap}
a.card:hover .foot span:last-child{text-decoration:underline}
@media (max-width:360px){a.card{gap:6px;padding:12px 13px 10px}.status{font-size:28px}.meta{gap:12px}.meta .s{display:none}}
${TERMINAL_CSS}
${PLAIN_CSS}
</style>
<script>
(function () {
  var t = (location.search.match(/[?&]theme=([a-z-]+)/) || [])[1];
  if (t === 'light') document.documentElement.className = 'light';
  else if (t === 'plain' || t === 'plain-dark') document.documentElement.className = t === 'plain' ? 'plain' : 'plain plain-dark';
  else if (${JSON.stringify(Object.keys(TERMINAL))}.indexOf(t) !== -1) document.documentElement.className = 'terminal ' + t;
})();
</script>
</head>
<body>
<a class="card" href="${pageUrl}" target="_blank" rel="noopener">
  <div class="top"><span class="name"><b>${esc(short)}</b>${route ? ` &middot; ${esc(route)}` : ''}</span><span class="live" id="live"><i></i><span id="live-t">Live</span></span></div>
  <div class="status loading" id="st">Checking&hellip;</div>
  <div class="note" id="note"></div>
  <div class="meta"><span>Temp <b id="t">&ndash;</b></span><span class="s">Summit <b id="e">&ndash;</b></span><span id="u"></span></div>
  <div class="foot"><span>Data: ${esc(agency)}</span><span>Pass Checker &#8599;</span></div>
</a>
<script>
(function () {
  var NAME = ${JSON.stringify(passName)};
  var $ = function (id) { return document.getElementById(id); };
  var WORD = { open: 'OPEN', restricted: 'OPEN', closed: 'CLOSED' };
  function show(p) {
    var s = WORD[p.status] ? p.status : null;
    $('st').textContent = s ? WORD[s] : 'Check DOT';
    $('st').className = 'status ' + (s || 'loading');
    var ev = (p.events || []).filter(function (e) { return e.type !== 'status' && e.description; });
    $('note').textContent = s && s !== 'open' && ev.length ? ev[0].description.replace(/\\*+/g, '').trim().replace(/^[^:]{0,40}:\\s*/, '') : '';
    if (p.temp_f != null) $('t').textContent = Math.round(p.temp_f) + '\\u00B0F';
    if (p.elevation_ft != null) $('e').textContent = Number(p.elevation_ft).toLocaleString() + ' ft';
    if (p.updated) {
      var m = Math.max(0, Math.round((Date.now() - new Date(p.updated)) / 60000));
      $('u').textContent = 'Updated ' + (m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 2880 ? Math.round(m / 60) + ' hr ago' : Math.round(m / 1440) + ' days ago');
      $('live').className = m < 180 ? 'live on' : 'live';
    }
  }
  function fail() {
    if ($('st').className.indexOf('loading') === -1) return; // keep the last good status
    $('st').textContent = 'Tap for status';
  }
  async function load() {
    try {
      for (var i = 0; i < 10; i++) {
        var d = await (await fetch('${API}/passes/${code}')).json();
        if (d.data) {
          var p = d.data.find(function (x) { return x.name === NAME; });
          return p ? show(p) : fail();
        }
        await new Promise(function (r) { setTimeout(r, 6000); });
      }
      fail();
    } catch (e) { fail(); }
  }
  load();
  setInterval(load, 5 * 60 * 1000);
})();
</script>
</body>
</html>
`;
}

function widgetPage({ SITE, head, footer, list }) {
  const first = list[0];
  return head(
    'Free Mountain Pass Status Widget for Your Website',
    'Add a live mountain pass status card to your website for free, in a plain style that fits any site, or the Pass Checker and terminal looks. Open or closed, chain and traction notes, summit temperature for 125 passes, updated automatically. No ads, no cookies, no sign-up.',
    `${SITE}/widget/`,
  ) + `
<style>
.wg{display:grid;gap:18px;margin:28px 0}
.wg label{display:block;font-family:var(--mono);font-size:10px;letter-spacing:2px;text-transform:uppercase;color:var(--dim);margin-bottom:6px}
.wg select,.wg textarea{width:100%;background:var(--bg2);color:var(--fg);border:1px solid var(--border);border-radius:10px;padding:11px 12px;font-size:15px;font-family:inherit}
.wg textarea{font-family:var(--mono);font-size:12px;line-height:1.5;height:150px;resize:vertical}
.wg .row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.wg .opts{display:flex;gap:10px}
.wg .opts button,.copy{background:var(--bg2);color:var(--dim);border:1px solid var(--border);border-radius:8px;padding:8px 14px;font-size:13px;cursor:pointer}
.wg .opts button.on{color:var(--fg);border-color:var(--green)}
.preview{border:1px dashed var(--border);border-radius:14px;padding:18px;display:flex;justify-content:center}
.preview.light{background:#f3f4f6}
.wg .opts{flex-wrap:wrap}
.wg .opts.term,.wg .opts.more{margin-top:10px}
.wg .hint + .opts.more{margin-top:8px}
.wg .opts.term button{font-family:var(--mono);display:inline-flex;align-items:center;gap:7px}
.wg .opts.term i{width:8px;height:8px;display:inline-block}
.wg .hint{font-size:12px;color:var(--dim);margin-top:8px}
.preview iframe{width:100%;max-width:420px;height:170px;border:0;display:block}
.copy{background:var(--green);color:#000;font-weight:800;border:0;margin-top:8px}
@media (max-width:520px){.wg .row{grid-template-columns:1fr}.preview{padding:10px}}
</style>
<div class="crumb"><a href="/">Pass Checker</a> / Free widget</div>
<h1>Put live pass status on your website</h1>
<p class="sub">Free for ski areas, lodges, shops, news sites, trailheads and anyone whose visitors drive a mountain pass.</p>
<p class="body-copy">Pick a pass and copy one line of code. The card shows whether the pass is <strong>open or closed</strong>, the summit temperature and the DOT's own note when chains or restrictions are in effect. Open with restrictions shows in yellow. It updates by itself every few minutes, straight from the agency's data.</p>

<div class="wg">
  <div class="row">
    <div><label for="w-region">State or province</label><select id="w-region"></select></div>
    <div><label for="w-pass">Pass</label><select id="w-pass"></select></div>
  </div>
  <div><label>Style</label><div class="opts"><button type="button" data-theme="plain" class="on">Plain</button><button type="button" data-theme="plain-dark">Plain dark</button></div>
    <p class="hint">Plain fits most websites. Want more character? Try the Pass Checker looks:</p>
    <div class="opts more"><button type="button" data-theme="dark">Pass Checker dark</button><button type="button" data-theme="light">Pass Checker light</button></div>
    <div class="opts term">${Object.entries(TERMINAL).map(([k, v]) => `<button type="button" data-theme="${k}"><i style="background:${v[1]};box-shadow:0 0 6px ${v[1]}"></i>${k.replace('terminal-', '').replace(/^./, c => c.toUpperCase())}</button>`).join('')}</div>
    <p class="hint">The terminal themes come from the Pass Checker app.</p></div>
  <div><label>Preview</label><div class="preview light" id="w-preview"><iframe id="w-frame" title="Pass status preview" src="/embed/${first.r.toLowerCase()}/${first.s}/?theme=plain"></iframe></div></div>
  <div><label for="w-code">Embed code</label><textarea id="w-code" readonly></textarea><button type="button" class="copy" id="w-copy">Copy code</button></div>
</div>

<h2>The fine print</h2>
<p class="body-copy"><strong>Free, with no sign-up.</strong> No ads, no cookies and no tracking scripts inside the card. Please keep the small text link under it; that link is what keeps the widget free.</p>
<p class="body-copy"><strong>Official data only.</strong> Widgets are offered for passes where Pass Checker reads the DOT's own feed directly: ${list.length} passes in ${new Set(list.map(x => x.r)).size} states and provinces. Every status is checked against the DOT every hour, and the results are public on the <a href="/accuracy/">accuracy report</a>.</p>
<p class="body-copy"><strong>For information only.</strong> Conditions change fast in the mountains. The card links to the full pass page, and drivers should always confirm with the DOT before they go.</p>
<p class="body-copy">Want a pass that isn't listed, or a different size? Email <a href="mailto:support@passchecker.app">support@passchecker.app</a>.</p>

<script>
(function () {
  var LIST = ${JSON.stringify(list)};
  var SITE = ${JSON.stringify(SITE)};
  var reg = document.getElementById('w-region'), ps = document.getElementById('w-pass');
  var frame = document.getElementById('w-frame'), code = document.getElementById('w-code');
  var theme = 'plain';
  var regions = [];
  LIST.forEach(function (x) { if (regions.indexOf(x.r) === -1) regions.push(x.r); });
  regions.forEach(function (r) {
    var n = LIST.filter(function (x) { return x.r === r; })[0].rn;
    reg.insertAdjacentHTML('beforeend', '<option value="' + r + '">' + n + '</option>');
  });
  function fillPasses(sel) {
    ps.innerHTML = '';
    LIST.filter(function (x) { return x.r === reg.value; }).forEach(function (x) {
      var o = document.createElement('option'); o.value = x.s; o.textContent = x.n; ps.appendChild(o);
    });
    if (sel) ps.value = sel;
  }
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }
  function update() {
    var x = LIST.filter(function (p) { return p.r === reg.value && p.s === ps.value; })[0];
    var path = x.r.toLowerCase() + '/' + x.s + '/';
    var q = theme === 'dark' ? '' : '?theme=' + theme;
    var src = SITE + '/embed/' + path + q;
    frame.src = '/embed/' + path + q;
    document.getElementById('w-preview').className = 'preview' + (theme === 'light' || theme === 'plain' ? ' light' : '');
    code.value =
      '<iframe src="' + src + '" title="' + esc(x.short) + ' live road status" width="100%" height="170" ' +
      'style="border:0;max-width:420px;display:block" loading="lazy"></iframe>\\n' +
      '<p style="font-size:12px;margin:6px 0 0"><a href="' + SITE + '/passes/' + path + '">' + esc(x.short) +
      ' road conditions</a> from Pass Checker</p>';
  }
  var want = (new URLSearchParams(location.search).get('pass') || '').split('/');
  if (want[0] && regions.indexOf(want[0].toUpperCase()) !== -1) reg.value = want[0].toUpperCase();
  fillPasses(want[1]);
  if (!ps.value) fillPasses();
  update();
  reg.addEventListener('change', function () { fillPasses(); update(); });
  ps.addEventListener('change', update);
  document.querySelectorAll('[data-theme]').forEach(function (b) {
    b.addEventListener('click', function () {
      theme = b.getAttribute('data-theme');
      document.querySelectorAll('[data-theme]').forEach(function (o) { o.className = o === b ? 'on' : ''; });
      update();
    });
  });
  document.getElementById('w-copy').addEventListener('click', function () {
    var btn = this;
    code.select();
    (navigator.clipboard ? navigator.clipboard.writeText(code.value) : Promise.reject()).catch(function () { document.execCommand('copy'); })
      .then(function () { btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = 'Copy code'; }, 1800); });
  });
})();
</script>
` + footer;
}

module.exports = function buildEmbeds(ctx) {
  const { DATA, ROOT, SITE, slugify, label, routeOf, LIVE_REGIONS } = ctx;
  const list = [];
  fs.rmSync(path.join(ROOT, 'embed'), { recursive: true, force: true });
  for (const region of DATA) {
    if (!LIVE_REGIONS.includes(region.code) || !AGENCY[region.code]) continue;
    for (const pass of region.passes) {
      const slug = slugify(pass.name);
      const name = label(region.code, pass.name);
      const route = routeOf(name);
      const dir = path.join(ROOT, 'embed', region.code.toLowerCase(), slug);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'index.html'), embedPage({ ...ctx, code: region.code, passName: pass.name, label: name, slug }));
      list.push({ r: region.code, rn: region.name, s: slug, n: name, short: name.replace(route || '', '').trim() });
    }
  }
  list.sort((a, b) => a.rn.localeCompare(b.rn) || a.n.localeCompare(b.n));
  fs.mkdirSync(path.join(ROOT, 'widget'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'widget', 'index.html'), widgetPage({ ...ctx, list }));
  return { count: list.length, has: (code, name) => list.some(x => x.r === code && x.s === slugify(name)) };
};
