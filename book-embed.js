/* Clean Shell online booking for the website.
   Paste on a page (Squarespace: a Code block):
     <div id="clean-shell-book"></div>
     <script src="https://YOUR-CRM-ADDRESS/book-embed.js" defer></script>
   Links can open it with a choice made: ?p=premium-interior (package), ?add=engine-bay-detail (add-on), ?size=M, ?offer=1.
   Packages, prices and open times come from the CRM (/api/booking). Styles live in a shadow root so the site's theme can't break them. */
(function () {
  var me = document.currentScript || document.querySelector('script[src*="book-embed.js"]');
  var origin = me ? new URL(me.src, location.href).origin : location.origin;
  var host = document.getElementById('clean-shell-book');
  if (!host || host.dataset.csReady) return; host.dataset.csReady = '1';
  host.textContent = '';
  var root = host.attachShadow({ mode: 'open' });
  var PHONE = '(205) 359-2482', TEL = '+12053592482';

  var CSS = `
:host{display:block;text-align:left}
*{box-sizing:border-box;min-width:0}
.bk{--n:#071c2f;--s:#f2f4f1;--sky:#a9d4f7;--sage:#a3b899;--m:#3b4d5e;--line:#c9d1d3;background:var(--s);color:var(--n);font-size:16px;line-height:1.5;letter-spacing:normal}
.w{max-width:1120px;margin:0 auto;padding:0 28px}
.head{background:var(--n);color:var(--s);padding:34px 0 0}
h1,h2,h3{font-family:var(--heading-font-font-family,inherit);font-weight:var(--heading-font-font-weight,700);line-height:1.15;margin:0;text-wrap:balance}
h1{font-size:clamp(32px,3.6vw,46px)}
h2{font-size:clamp(25px,2.6vw,32px)}
p{margin:0}
.head p{font-size:18px;margin-top:8px;color:#d5dde2}
.steps{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;list-style:none;margin:26px 0 0;padding:0 0 22px}
.steps button{all:unset;display:block;width:100%;box-sizing:border-box;border-top:4px solid #2c4a66;padding-top:9px;font-weight:700;color:#9fb0be}
.steps .was button{border-color:var(--sage);color:var(--s);cursor:pointer}
.steps .now button{border-color:var(--sky);color:var(--s)}
.steps .was button:hover{text-decoration:underline;text-underline-offset:4px}
.body{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:44px;padding-top:40px;padding-bottom:72px;align-items:start}
.lead{color:var(--m);margin-top:6px}
.lead a,.fine a{color:inherit;text-underline-offset:3px}
label.f{display:block;font-weight:700;margin:22px 0 7px}
label.f small,legend small{font-weight:400;color:var(--m);font-size:inherit}
input.t,select.t,textarea.t{width:100%;font:inherit;color:inherit;background:#fff;border:1px solid #8b98a3;border-radius:12px;padding:13px 15px;-webkit-appearance:none;appearance:none}
select.t{padding-right:42px;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='9' fill='none' stroke='%23071c2f' stroke-width='2'%3E%3Cpath d='M1 1l6 6 6-6'/%3E%3C/svg%3E") no-repeat right 16px center}
textarea.t{min-height:104px;resize:vertical}
input.t:focus,select.t:focus,textarea.t:focus{outline:3px solid var(--sky);outline-offset:0;border-color:var(--n)}
.bad{border-color:#b3261e!important}
.two{display:grid;grid-template-columns:1fr 1fr;gap:0 18px}
fieldset{border:0;margin:24px 0 0;padding:0}
legend{font-weight:700;padding:0;margin-bottom:9px}
button{font:inherit;color:inherit}
.pick{display:block;width:100%;text-align:left;background:#fff;border:0;border-radius:18px;padding:0;cursor:pointer;box-shadow:inset 0 0 0 1px var(--line);overflow:hidden;position:relative}
.pick:hover{box-shadow:inset 0 0 0 2px #7f909c}
.pick[aria-checked=true]:before{content:"";position:absolute;inset:0;border:3px solid var(--n);border-radius:18px;z-index:1}
:focus-visible{outline:3px solid #4f9fdc;outline-offset:3px}
.sizes{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.sizes .pick{padding:15px 17px}
.pick b{color:var(--n);display:block;font-size:19px;line-height:1.25}
.pick span{color:var(--m)}
.tabs{display:flex;flex-wrap:wrap;gap:6px 26px;margin:22px 0 20px;border-bottom:1px solid var(--line)}
.tabs button{background:none;border:0;border-bottom:4px solid transparent;padding:6px 0 9px;font-weight:700;color:var(--m);cursor:pointer;margin-bottom:-1px}
.tabs button[aria-selected=true]{border-color:var(--n);color:var(--n)}
.list{display:grid;gap:14px}
.pk{display:grid;grid-template-columns:172px minmax(0,1fr) auto}
.pk{min-height:132px;align-content:start}
.pk img{position:absolute;left:0;top:0;width:172px;height:100%;object-fit:cover;object-position:50% 60%}
.pk .t1{grid-column:2}
.pk .t1{padding:18px 8px 0 20px}
.pk .t1 b{font-size:22px;font-family:var(--heading-font-font-family,inherit)}
.pk .t1 em{font-style:normal;font-weight:700;font-size:14px;color:#46613b;display:block}
.pk .pr{padding:18px 22px 0 0;font-size:25px;font-weight:800;color:var(--n);text-align:right}
.pk .in{grid-column:2/4;padding:10px 22px 18px 20px}
.pk .in i{font-style:normal;font-weight:700;color:var(--n);display:block;margin-bottom:3px}
.pk .in ul,.sum ul{list-style:none;margin:0;padding:0}
.pk .in ul{display:grid;grid-template-columns:1fr 1fr;gap:2px 20px}
.tick{position:relative;padding-left:23px;color:var(--n);line-height:1.4;padding-top:2px;padding-bottom:2px}
.tick:before{content:"";position:absolute;left:2px;top:8px;width:11px;height:5px;border:solid #55714a;border-width:0 0 3px 3px;transform:rotate(-45deg)}
.amount{background:#fff;border-radius:18px;padding:18px 20px;margin-top:14px;box-shadow:inset 0 0 0 1px var(--line)}
.amount .sizes{margin-top:10px}
.amount .sizes .pick{padding:12px 14px}
.amount .sizes b{font-size:17px}
.add{display:grid;grid-template-columns:30px minmax(0,1fr) auto;gap:14px;align-items:center;padding:16px 20px}
.add .box{width:26px;height:26px;border-radius:7px;border:2px solid #7f909c;position:relative;background:#fff}
.add[aria-checked=true] .box{background:var(--n);border-color:var(--n)}
.add[aria-checked=true] .box:after{content:"";position:absolute;left:4px;top:5px;width:12px;height:6px;border:solid #fff;border-width:0 0 3px 3px;transform:rotate(-45deg)}
.add .p{font-weight:800;font-size:19px;color:var(--n);white-space:nowrap}
.offer{background:#dfe8da;box-shadow:none;margin-bottom:26px}
.offer:hover{box-shadow:inset 0 0 0 2px var(--sage)}
.offer .p s{font-weight:400;font-size:16px;color:var(--m);display:block;text-align:right}
h3{font-size:20px;margin:26px 0 12px}
.link{background:none;border:0;padding:12px 0;text-decoration:underline;text-underline-offset:4px;cursor:pointer;font-weight:700}
.when{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:34px;margin-top:24px;align-items:start}
.cal{background:#fff;border-radius:18px;padding:18px;box-shadow:inset 0 0 0 1px var(--line)}
.mon{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.mon b{font-size:19px}
.mon button{width:44px;height:44px;border:0;background:none;border-radius:50%;cursor:pointer;font-size:24px;line-height:1}
.mon button:hover:not(:disabled){background:var(--s)}
.mon button:disabled{opacity:.25;cursor:default}
.grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center}
.grid small{font-size:14px;color:var(--m);padding:4px 0}
.grid button{border:0;background:none;aspect-ratio:1;max-height:52px;width:100%;border-radius:12px;color:#6d7b87;padding:0}
.grid button:not(:disabled){background:#dfe8da;color:var(--n);font-weight:800;cursor:pointer}
.grid button:not(:disabled):hover{background:#c9d8c1}
.grid button[aria-pressed=true]{background:var(--n)!important;color:var(--s)!important}
.win{display:grid;gap:10px;margin-top:12px}
.win .pick{padding:15px 18px}
.win .pick:disabled{cursor:default;background:transparent;box-shadow:inset 0 0 0 1px var(--line)}
.win .pick:disabled b{color:#6d7b87;font-weight:400;text-decoration:line-through}
.sum{position:sticky;top:24px;background:#fff;border-radius:18px;padding:22px 22px 24px;box-shadow:inset 0 0 0 1px var(--line)}
.sum h2{font-size:22px;margin-bottom:8px}
.sum li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px;padding:9px 0;border-top:1px solid #e0e5e3}
.sum li:first-child{border:0}
.sum li span{color:var(--m)}
.tot{display:flex;justify-content:space-between;align-items:baseline;border-top:2px solid var(--n);margin-top:6px;padding-top:12px;font-weight:700}
.tot b{font-size:30px;line-height:1;font-weight:800}
.fine{color:var(--m);font-size:15px;margin-top:12px}
.nav{display:flex;align-items:center;gap:24px;margin-top:32px}
.go{background:var(--n);color:var(--s);border:0;border-radius:999px;padding:15px 34px;font-weight:700;font-size:17px;cursor:pointer;text-decoration:none;display:inline-block;text-align:center}
.go:hover{background:#17395a}
.go:disabled{opacity:.6;cursor:default}
.go.sage{background:var(--sage);color:var(--n)}
.err{color:#9c1c15;font-weight:700;margin-top:16px}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.bar{display:none}
.done{max-width:696px;padding-top:56px;padding-bottom:84px}
.done .next{margin:26px 0;padding:0;list-style:none;counter-reset:n}
.done .next li{counter-increment:n;padding:14px 0 14px 46px;position:relative;border-top:1px solid var(--line)}
.done .next li:before{content:counter(n);position:absolute;left:4px;top:12px;font-weight:800;font-size:22px;font-family:var(--heading-font-font-family,inherit)}
.done .next b{display:block}
@media(max-width:860px){
.w{padding:0 18px}
.head{padding-top:24px}
.head p{font-size:16px}
.steps{margin-top:18px;padding-bottom:16px;gap:5px}
.steps button{font-size:14px;padding-top:7px}
.body{grid-template-columns:minmax(0,1fr);padding-top:28px;padding-bottom:120px;gap:0}
.sum{position:static;margin-top:32px}
.pk{grid-template-columns:104px minmax(0,1fr) auto}
.pk{min-height:112px}
.pk img{width:104px;height:112px}
.pk .t1{min-height:112px}
.pk .t1{padding:14px 6px 12px 14px}
.pk .pr{padding:14px 16px 0 0;font-size:22px}
.pk .in{grid-column:1/4;padding:12px 16px 16px}
.pk .in ul,.two,.when{grid-template-columns:minmax(0,1fr)}
.sizes{gap:8px}
.sizes .pick{padding:12px 11px}
.sizes .pick span{font-size:14px;line-height:1.3;display:block}
.add{padding:14px 15px;gap:12px}
.tabs{gap:4px 20px}
.nav .go{display:none}
.nav{margin-top:18px}
.bar{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:50;background:#fff;box-shadow:0 -1px 0 var(--line),0 -8px 24px rgba(7,28,47,.12);padding:11px 18px calc(11px + env(safe-area-inset-bottom,0px));align-items:center;justify-content:space-between;gap:14px}
.bar div{line-height:1.2}
.bar b{font-size:23px;font-weight:800;display:block}
.bar span{color:var(--m);font-size:14px}
.bar .go{padding:14px 28px}
.done{padding-top:36px;padding-bottom:60px}
}
@media(prefers-reduced-motion:no-preference){.pick,.go{transition:box-shadow .15s,background .15s}}
`;

  var e = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var $ = function (q) { return root.querySelector(q); }, $$ = function (q) { return Array.prototype.slice.call(root.querySelectorAll(q)); };
  var usd = function (n) { return '$' + n.toLocaleString('en-US'); };
  var SIZES = { S: ['Small', 'Sedan, coupe or hatchback'], M: ['Medium', '2-row SUV or midsize truck'], L: ['Large', '3-row SUV, full-size truck or minivan'] };
  var AMOUNT = { S: ['Minimal', 'Mirror caps, cowl or a bumper strip'], M: ['Moderate', 'Bumper trim plus several pieces'], L: ['Extensive', 'Flares, rockers and full bumpers'] };
  var STEPS = ['Your car', 'Package', 'Add-ons', 'Day', 'Details'];
  var menu, days = [], step = 0, tab = 'full', more = false, month = null, sending = false, error = '';
  var st = { vehicle: '', city: '', size: '', pkg: '', trim: 'S', addons: [], offer: false, date: '', start: '', name: '', phone: '', email: '', address: '', dirty: false, utilities: '', heard: '', heardNote: '', referredBy: '', notes: '', website: '' };

  var byId = function (list, id) { return list.filter(function (x) { return x.id === id; })[0]; };
  var pkg = function () { return byId(menu.packages, st.pkg); };
  // Links can pick a package before the size is known: show the small price as "from" until then.
  var size = function () { return st.size || 'S'; }, from = function () { var p = pkg(); return st.size || !p || p.trim || typeof p.price === 'number' ? '' : 'from '; };
  var priceOf = function (x) { return typeof x.price === 'number' ? x.price : x.price[x.trim ? st.trim : size()]; };
  var offerFor = function () { return st.pkg && menu.offers[st.pkg]; };
  var allowed = function (id) { var p = pkg(); return p && id !== p.id && (p.has || []).indexOf(id) < 0; };
  var addons = function () { return st.addons.filter(allowed).map(function (id) { return byId(menu.addons, id); }); };
  var usesTrim = function () { return (pkg() && pkg().trim) || addons().some(function (a) { return a.trim; }); };
  var pkgPrice = function () { var o = st.offer && offerFor(); return o ? o.price[size()] : priceOf(pkg()); };
  var total = function () { return pkg() ? pkgPrice() + addons().reduce(function (n, a) { return n + priceOf(a); }, 0) : 0; };
  var mins = function () { return pkg().mins + addons().reduce(function (n, a) { return n + a.mins; }, 0); };
  var ok = function (d, i) { return d.windows[i].room >= mins() && (!pkg().allDay || i === 0); };
  var openDay = function (d) { return d.windows.some(function (_, i) { return ok(d, i); }); };
  var day = function (k) { return new Date(k + 'T12:00:00'); };
  var fmtDay = function (k, o) { return day(k).toLocaleDateString('en-US', o || { weekday: 'long', month: 'long', day: 'numeric' }); };
  var clock = function (t) { var p = t.split(':').map(Number); return (p[0] % 12 || 12) + (p[1] ? ':' + String(p[1]).padStart(2, '0') : ''); };
  var fmtWin = function (w) { return clock(w.start) + ' to ' + clock(w.end) + (+w.end.slice(0, 2) < 12 ? ' AM' : ' PM'); };
  var win = function () { var d = days.filter(function (x) { return x.date === st.date; })[0]; return d && d.windows.filter(function (w) { return w.start === st.start; })[0]; };

  function pick(attr, val, on, cls, inner, role) { return '<button type="button" role="' + (role || 'radio') + '" aria-checked="' + !!on + '" class="pick ' + (cls || '') + '" data-' + attr + '="' + e(val) + '">' + inner + '</button>'; }
  function field(k, label, attrs, hint) { return '<label class="f" for="bk-' + k + '">' + label + (hint ? ' <small>' + hint + '</small>' : '') + '</label><input class="t" id="bk-' + k + '" data-in="' + k + '" value="' + e(st[k]) + '" ' + (attrs || '') + '>'; }

  function carStep() {
    return '<h2>What are we cleaning?</h2><p class="lead">We come to your home or work, so you don’t drive anywhere.</p>' +
      field('vehicle', 'Year, make and model', 'placeholder="2021 Honda CR-V" autocomplete="off"') +
      '<fieldset role="radiogroup" aria-labelledby="bk-sz"><legend id="bk-sz">Vehicle size</legend><div class="sizes">' + Object.keys(SIZES).map(function (k) { return pick('size', k, st.size === k, '', '<b>' + SIZES[k][0] + '</b><span>' + SIZES[k][1] + '</span>'); }).join('') + '</div></fieldset>' +
      field('city', 'City or ZIP', 'autocomplete="postal-code" placeholder="Canton"');
  }
  function amountHtml() {
    return '<div class="amount" role="radiogroup" aria-label="How much trim"><strong>How much trim do you have?</strong><div class="sizes">' + Object.keys(AMOUNT).map(function (k) { return pick('trim', k, st.trim === k, '', '<b>' + AMOUNT[k][0] + '</b><span>' + AMOUNT[k][1] + '</span>'); }).join('') + '</div></div>';
  }
  function packageStep() {
    return '<h2>Pick your package</h2><p class="lead">Prices are for a ' + SIZES[st.size][0].toLowerCase() + ' vehicle. Not sure? <a href="sms:' + TEL + '">Text us a photo</a>.</p>' +
      '<div class="tabs" role="tablist">' + menu.groups.map(function (g) { return '<button type="button" role="tab" aria-selected="' + (tab === g.id) + '" data-tab="' + g.id + '">' + e(g.name) + '</button>'; }).join('') + '</div>' +
      '<div class="list" role="radiogroup" aria-label="Package">' + menu.packages.filter(function (p) { return p.group === tab; }).map(function (p) {
        var on = st.pkg === p.id;
        return pick('pkg', p.id, on, 'pk', '<img src="' + e(p.img) + '?format=500w" alt="" decoding="sync"><span class="t1">' + (p.popular ? '<em>Most popular</em>' : '') + '<b>' + e(p.name) + '</b><span>' + e(p.best) + '</span></span><span class="pr">' + usd(priceOf(p)) + '</span>' +
          (on ? '<span class="in">' + (p.plus ? '<i>' + e(p.plus) + '</i>' : '') + '<ul>' + p.items.map(function (i) { return '<li class="tick">' + e(i) + '</li>'; }).join('') + '</ul></span>' : '')) + (on && p.trim ? amountHtml() : '');
      }).join('') + '</div>';
  }
  function addRow(a) { return pick('add', a.id, st.addons.indexOf(a.id) >= 0, 'add', '<span class="box"></span><span><b>' + e(a.name) + '</b><span>' + e(a.desc) + '</span></span><span class="p">' + (a.from ? 'from ' : '') + usd(priceOf(a)) + '</span>', 'checkbox'); }
  function addonStep() {
    var p = pkg(), o = offerFor(), list = menu.addons.filter(function (a) { return allowed(a.id); });
    var top = list.filter(function (a) { return p.add.indexOf(a.id) >= 0; }).sort(function (a, b) { return p.add.indexOf(a.id) - p.add.indexOf(b.id); });
    var rest = list.filter(function (a) { return p.add.indexOf(a.id) < 0; });
    var open = more || rest.some(function (a) { return st.addons.indexOf(a.id) >= 0; });
    var visit = usd(menu.visit[size()]);
    return '<h2>Add anything else?</h2><p class="lead">These are all optional. You can skip this step.</p>' +
      (o ? '<h3>New Year offer</h3>' + pick('offer', '1', st.offer, 'add offer', '<span class="box"></span><span><b>Pay ' + usd(o.price[size()]) + ' for this ' + (p.group === 'ceramic' ? 'coating' : 'detail') + '</b><span>When you sign up for 6 months of monthly visits at ' + visit + ' each.</span></span><span class="p"><s>' + usd(priceOf(p)) + '</s>' + usd(o.price[size()]) + '</span>', 'checkbox') : '') +
      '<h3' + (o ? '' : ' style="margin-top:22px"') + '>Goes well with ' + e(p.full.replace(' Ceramic Coating', '')) + '</h3><div class="list">' + top.map(addRow).join('') + '</div>' +
      (open ? '<h3>More add-ons</h3><div class="list">' + rest.map(addRow).join('') + '</div>' : '<button type="button" class="link" data-more>See all add-ons</button>') +
      (addons().some(function (a) { return a.trim; }) ? amountHtml() : '');
  }
  function dayStep() {
    var first = days.filter(openDay)[0];
    if (!first) return '<h2>No open times right now</h2><p class="lead">Call or text us and we’ll find you a time.</p><p style="margin-top:20px"><a class="go" href="sms:' + TEL + '">Text ' + PHONE + '</a></p>';
    if (st.date && !days.some(function (d) { return d.date === st.date && openDay(d); })) { st.date = ''; st.start = ''; }
    if (!st.date) { st.date = first.date; month = null; }
    if (!month) month = st.date.slice(0, 7);
    var cur = days.filter(function (d) { return d.date === st.date; })[0];
    if (st.start && !cur.windows.some(function (w, i) { return w.start === st.start && ok(cur, i); })) st.start = '';
    var months = days.filter(openDay).map(function (d) { return d.date.slice(0, 7); }), y = +month.slice(0, 4), m = +month.slice(5);
    var n = new Date(y, m, 0).getDate(), pad = new Date(y, m - 1, 1).getDay(), cells = '';
    for (var i = 0; i < pad; i++) cells += '<span></span>';
    for (i = 1; i <= n; i++) {
      var k = month + '-' + String(i).padStart(2, '0'), d = days.filter(function (x) { return x.date === k; })[0], can = d && openDay(d);
      cells += '<button type="button" data-day="' + k + '" aria-label="' + fmtDay(k) + '" aria-pressed="' + (k === st.date) + '"' + (can ? '' : ' disabled') + '>' + i + '</button>';
    }
    return '<h2>Pick a day and arrival time</h2><p class="lead">We’ll arrive during the time you choose.' + (pkg().allDay ? ' Coatings take most of the day, so they start in the morning.' : '') + '</p>' +
      '<div class="when"><div class="cal"><div class="mon"><button type="button" data-mon="-1" aria-label="Previous month"' + (months.some(function (x) { return x < month; }) ? '' : ' disabled') + '>‹</button><b aria-live="polite">' + new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) + '</b><button type="button" data-mon="1" aria-label="Next month"' + (months.some(function (x) { return x > month; }) ? '' : ' disabled') + '>›</button></div>' +
      '<div class="grid">' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(function (x) { return '<small>' + x + '</small>'; }).join('') + cells + '</div></div>' +
      '<div role="radiogroup" aria-label="Arrival time"><h3 style="margin:0">' + fmtDay(st.date) + '</h3><div class="win">' + cur.windows.map(function (w, i) {
        var can = ok(cur, i);
        return '<button type="button" role="radio" aria-checked="' + (st.start === w.start) + '" class="pick" data-win="' + w.start + '"' + (can ? '' : ' disabled') + '><b>' + fmtWin(w) + '</b>' + (can ? '' : '<span>' + (w.room ? 'Not enough time for this job' : 'Taken') + '</span>') + '</button>';
      }).join('') + '</div></div></div>';
  }
  // Values match the CRM's own list of referral sources, so its reports count them.
  var HEARD = ['Google', 'Instagram', 'Facebook', 'TikTok', 'Nextdoor', 'Friend or family', ['Saw the truck', 'Saw your truck'], ['Repeat client', 'I’ve booked with you before'], ['Other', 'Somewhere else']];
  function heardField() {
    return '<label class="f" for="bk-heard">How did you hear about us? <small>(optional)</small></label><select class="t" id="bk-heard" data-in="heard"><option value="">Choose one</option>' +
      HEARD.map(function (h) { var v = h.pop ? h[0] : h; return '<option value="' + v + '"' + (st.heard === v ? ' selected' : '') + '>' + (h.pop ? h[1] : h) + '</option>'; }).join('') + '</select>' +
      (st.heard === 'Friend or family' ? field('referredBy', 'Who sent you?', 'placeholder="Their first and last name" autocomplete="off"', '(optional)') : st.heard === 'Other' ? field('heardNote', 'Where was it?', 'autocomplete="off"', '(optional)') : '');
  }
  function detailStep() {
    var radio = function (v, t) { return pick('util', v, st.utilities === v, '', '<b>' + t + '</b>'); };
    return '<h2>Where should we come?</h2><p class="lead">We only use this for your booking.</p>' +
      '<div class="two"><div>' + field('name', 'Name', 'autocomplete="name"') + '</div><div>' + field('phone', 'Mobile number', 'type="tel" autocomplete="tel" inputmode="tel"') + '</div></div>' +
      '<div class="two"><div>' + field('address', 'Street address', 'autocomplete="street-address"') + '</div><div>' + field('city', 'City or ZIP', 'autocomplete="address-level2"') + '</div></div>' +
      field('email', 'Email', 'type="email" autocomplete="email"', '(optional)') +
      '<fieldset role="radiogroup" aria-labelledby="bk-ut"><legend id="bk-ut">Is there an outdoor spigot and power outlet we can use?</legend><div class="sizes" style="grid-template-columns:1fr 1fr">' + radio('yes', 'Yes') + radio('unsure', 'Not sure') + '</div></fieldset>' +
      '<div style="margin-top:20px">' + pick('dirty', '1', st.dirty, 'add', '<span class="box"></span><span><b>Pet hair, stains or heavy dirt</b><span>This can add to the price, starting at $50. We’ll tell you before we start.</span></span><span></span>', 'checkbox') + '</div>' +
      '<label class="f" for="bk-notes">Anything we should know? <small>(optional)</small></label><textarea class="t" id="bk-notes" data-in="notes" placeholder="Gate code, where to park, spots that bother you">' + e(st.notes) + '</textarea>' + heardField() +
      '<div class="hp" aria-hidden="true"><label>Website<input data-in="website" tabindex="-1" autocomplete="off"></label></div>';
  }
  function summary() {
    var p = pkg(), w = win(), li = [];
    if (st.vehicle || st.size) li.push('<li><div>' + e(st.vehicle || 'Your car') + (st.size ? '<br><span>' + SIZES[st.size][0] + '</span>' : '') + '</div></li>');
    if (p) li.push('<li><div>' + e(p.full) + (p.trim ? '<br><span>' + AMOUNT[st.trim][0] + '</span>' : st.offer && offerFor() ? '<br><span>With 6 months of visits at ' + usd(menu.visit[size()]) + '</span>' : '') + '</div><b>' + from() + usd(pkgPrice()) + '</b></li>');
    if (p) addons().forEach(function (a) { li.push('<li><div>' + e(a.name) + (a.trim ? '<br><span>' + AMOUNT[st.trim][0] + '</span>' : '') + '</div><b>' + usd(priceOf(a)) + '</b></li>'); });
    if (w && step > 2) li.push('<li><div>' + fmtDay(st.date) + '<br><span>Arriving ' + fmtWin(w) + '</span></div></li>');
    return '<aside class="sum"><h2>Your booking</h2>' + (li.length ? '<ul>' + li.join('') + '</ul>' : '<p class="fine" style="margin:0">Your car, package and price will show here.</p>') +
      (p ? '<div class="tot"><span>Total</span><b>' + from() + usd(total()) + '</b></div>' : '') + '<p class="fine">No deposit. You pay after the work is done.' + (step === 4 ? ' Outside our usual area, a travel fee from $40 may apply. We’ll tell you first.' : '') + '</p></aside>';
  }
  var nextLabel = function () { return sending ? 'Sending…' : step === 4 ? 'Send my request' : step === 2 && !addons().length && !(st.offer && offerFor()) ? 'Skip add-ons' : 'Continue'; };

  function draw(focus) {
    var stuck = step === 3 && !days.some(openDay);
    $('.app').innerHTML = '<div class="head"><div class="w"><h1>Book your detail</h1><p>Pick your time. Jax approves every booking and texts you to confirm.</p><ol class="steps">' +
      STEPS.map(function (s, i) { return '<li class="' + (i < step ? 'was' : i === step ? 'now' : '') + '"' + (i === step ? ' aria-current="step"' : '') + '><button type="button"' + (i < step ? ' data-go="' + i + '"' : ' tabindex="-1" disabled') + '>' + s + '</button></li>'; }).join('') + '</ol></div></div>' +
      '<div class="w body"><div class="main" tabindex="-1" style="outline:0">' + [carStep, packageStep, addonStep, dayStep, detailStep][step]() +
      '<p class="err" role="alert">' + e(error) + '</p><div class="nav">' + (stuck ? '' : '<button type="button" class="go" data-next' + (sending ? ' disabled' : '') + '>' + nextLabel() + '</button>') + (step ? '<button type="button" class="link" data-go="' + (step - 1) + '">Back</button>' : '') + '</div></div>' + summary() + '</div>' +
      (stuck ? '' : '<div class="bar"><div>' + (pkg() ? '<b>' + from() + usd(total()) + '</b><span>No deposit</span>' : '<span>Step ' + (step + 1) + ' of 5</span>') + '</div><button type="button" class="go" data-next' + (sending ? ' disabled' : '') + '>' + nextLabel() + '</button></div>');
    $$('.err').forEach(function (x) { x.hidden = !error; });
    if (focus) { var el = root.querySelector(focus); if (el) el.focus({ preventScroll: true }); }
  }
  function go(n) {
    step = n; error = ''; draw('.main');
    var y = host.getBoundingClientRect().top; if (y < 0) window.scrollTo(0, window.pageYOffset + y - 12);
  }
  // Everything needed before leaving a step: [message, field to jump to]
  function missing(s) {
    if (s === 0) { if (!st.vehicle.trim()) return ['Add your year, make and model.', 'vehicle']; if (!st.size) return ['Pick your vehicle size.']; if (!st.city.trim()) return ['Add your city or ZIP.', 'city']; }
    if (s === 1 && !pkg()) return ['Pick a package.'];
    if (s === 3 && !win()) return ['Pick an arrival time.'];
    if (s === 4) {
      if (!st.name.trim()) return ['Add your name.', 'name'];
      if (st.phone.replace(/\D/g, '').replace(/^1/, '').length !== 10) return ['Add a 10-digit mobile number so we can text you.', 'phone'];
      if (!st.address.trim()) return ['Add the street address.', 'address'];
      if (!st.city.trim()) return ['Add your city or ZIP.', 'city'];
      if (!st.utilities) return ['Tell us about the spigot and outlet.'];
    }
    return null;
  }
  function next() {
    if (sending) return;
    var m = missing(step);
    if (m) {
      error = m[0]; draw();
      var f = m[1] && $('#bk-' + m[1]); if (f) { f.classList.add('bad'); f.setAttribute('aria-invalid', 'true'); f.focus(); } else { var x = $('.err'); x.scrollIntoView({ block: 'center' }); }
      return;
    }
    if (step < 4) return go(step + 1);
    send();
  }
  function send() {
    sending = true; error = ''; draw();
    var body = { pkg: st.pkg, size: st.size, trim: st.trim, addons: addons().map(function (a) { return a.id; }), offer: !!(st.offer && offerFor()) };
    ['date', 'start', 'vehicle', 'city', 'name', 'phone', 'email', 'address', 'dirty', 'utilities', 'heard', 'notes', 'website'].forEach(function (k) { body[k] = st[k]; });
    if (st.heard === 'Friend or family') body.referredBy = st.referredBy;
    if (st.heard === 'Other') body.heardNote = st.heardNote;
    fetch(origin + '/api/booking', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        sending = false;
        if (r.ok) return finished();
        if (j.days) { days = j.days; st.start = ''; go(3); }
        error = j.error || 'That didn’t send. Please try again, or text us at ' + PHONE + '.'; draw();
      });
    }).catch(function () { sending = false; error = 'That didn’t send. Check your connection and try again, or text us at ' + PHONE + '.'; draw(); });
  }
  function finished() {
    var w = win();
    $('.app').innerHTML = '<div class="w done"><h1 tabindex="-1" style="outline:0">Request sent. It’s not booked just yet.</h1><p class="lead" style="font-size:18px">Thanks, ' + e(st.name.trim().split(/\s+/)[0]) + '. We’re holding ' + fmtDay(st.date) + ', ' + fmtWin(w) + ' for you.</p>' +
      '<ol class="next"><li><b>Jax looks over your request</b>Every booking is approved by hand.</li><li><b>You get a text at ' + e(st.phone.trim()) + '</b>It confirms your time, or offers another one.</li><li><b>We come to you</b>No deposit. You pay after the work is done.</li></ol>' +
      '<p>' + e(pkg().full) + addons().map(function (a) { return ', ' + e(a.name.toLowerCase()); }).join('') + ': <strong>' + usd(total()) + '</strong></p><p style="margin-top:8px">Need to change something? Text <a href="sms:' + TEL + '" style="color:inherit">' + PHONE + '</a>.</p></div>';
    $('h1').focus({ preventScroll: true });
    var y = host.getBoundingClientRect().top; if (y < 0) window.scrollTo(0, window.pageYOffset + y - 12);
  }
  function closed(msg) {
    $('.app').innerHTML = '<div class="w done"><h1>Book your detail</h1><p class="lead" style="font-size:18px">' + msg + '</p><p style="margin-top:24px"><a class="go" href="sms:' + TEL + '">Text us</a> &nbsp; <a class="link" style="color:inherit" href="tel:' + TEL + '">Call ' + PHONE + '</a></p></div>';
  }

  root.innerHTML = '<style>' + CSS + '</style><div class="bk app"><div class="w done"><p>Loading open times…</p></div></div>';
  root.addEventListener('input', function (ev) { var k = ev.target.dataset && ev.target.dataset.in; if (k) { st[k] = ev.target.value; ev.target.classList.remove('bad'); if (k === 'heard') draw('#bk-heard'); } });
  root.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') { ev.preventDefault(); next(); } });
  root.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b || b.disabled) return;
    var d = b.dataset, at = function (a, v) { return '[data-' + a + '="' + v + '"]'; };
    if ('next' in d) return next();
    if (d.go) return go(+d.go);
    error = '';
    if (d.size) { st.size = d.size; return draw(at('size', d.size)); }
    if (d.tab) { tab = d.tab; return draw(at('tab', d.tab)); }
    if (d.pkg) { st.pkg = d.pkg; if (!offerFor()) st.offer = false; return draw(at('pkg', d.pkg)); }
    if (d.trim) { st.trim = d.trim; return draw(at('trim', d.trim)); }
    if (d.add) { var i = st.addons.indexOf(d.add); if (i < 0) st.addons.push(d.add); else st.addons.splice(i, 1); return draw(at('add', d.add)); }
    if (d.offer) { st.offer = !st.offer; return draw('[data-offer]'); }
    if ('more' in d) { more = true; return draw('.main'); }
    if (d.mon) { month = new Date(+month.slice(0, 4), +month.slice(5) - 1 + +d.mon, 15).toLocaleDateString('en-CA').slice(0, 7); return draw(at('mon', d.mon)); }
    if (d.day) { st.date = d.day; return draw(at('day', d.day)); }
    if (d.win) { st.start = d.win; return draw(at('win', d.win)); }
    if (d.util) { st.utilities = d.util; return draw(at('util', d.util)); }
    if (d.dirty) { st.dirty = !st.dirty; return draw('[data-dirty]'); }
  });

  fetch(origin + '/api/booking').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
    if (!j.on) return closed('Online booking is closed right now. Call or text us and we’ll get you on the schedule.');
    menu = j; days = j.days;
    var q = new URLSearchParams(location.search), p = byId(menu.packages, q.get('p')), a = q.get('add');
    if (p) { st.pkg = p.id; tab = p.group; st.offer = q.get('offer') === '1' && !!menu.offers[p.id]; }
    if (byId(menu.addons, a)) st.addons = [a];
    if (SIZES[q.get('size')]) st.size = q.get('size');
    draw();
  }).catch(function () { closed('Online booking isn’t loading right now. Call or text us and we’ll get you on the schedule.'); });
})();
