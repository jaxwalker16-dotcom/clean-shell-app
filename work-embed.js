/* Clean Shell "Recent work" gallery for the website.
   Paste on any page (Squarespace: a Code block):
     <div id="clean-shell-work"></div>
     <script src="https://YOUR-CRM-ADDRESS/work-embed.js" defer></script>
   Optional on the div: data-limit="6" (how many jobs), data-title="Recent work" (or "none" to hide the heading).
   Posts come from the CRM's close-out screen ("Your website"). Styles live in a shadow root so the site's theme can't break them. */
(function () {
  var me = document.currentScript || document.querySelector('script[src*="work-embed.js"]');
  var origin = me ? new URL(me.src, location.href).origin : location.origin;
  var host = document.getElementById('clean-shell-work');
  if (!host) { host = document.createElement('div'); host.id = 'clean-shell-work'; if (me && me.parentNode) me.parentNode.insertBefore(host, me); else document.body.appendChild(host); }
  if (host.dataset.csReady) return; host.dataset.csReady = '1';
  var limit = Math.max(1, Math.min(100, parseInt(host.dataset.limit, 10) || 100));
  var heading = host.dataset.title == null ? 'Recent work' : host.dataset.title;
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;

  var css = ':host{display:block}' +
    '.w{--n:#071C2F;--sky:#AFD8FF;--m:#5C6B7A;--line:#E2E6E1;font:16px/1.5 -apple-system,BlinkMacSystemFont,"SF Pro Text",Inter,system-ui,sans-serif;color:var(--n);letter-spacing:-.01em}' +
    '.w *{box-sizing:border-box}' +
    '.w h2{font-size:clamp(26px,4vw,36px);letter-spacing:-.03em;line-height:1.1;margin:0 0 6px}' +
    '.w .lead{color:var(--m);margin:0 0 20px}' +
    '.w .grid{display:grid;gap:20px;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr))}' +
    '.w .card{background:#fff;border:1px solid var(--line);border-radius:18px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 1px 2px rgba(7,28,47,.06)}' +
    '.w .ph{position:relative;background:var(--n)}' +
    '.w .strip{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;-webkit-overflow-scrolling:touch}' +
    '.w .strip::-webkit-scrollbar{display:none}' +
    '.w .strip button{flex:0 0 100%;scroll-snap-align:start;border:0;padding:0;margin:0;background:none;cursor:zoom-in;display:block}' +
    '.w .strip img{width:100%;aspect-ratio:4/5;object-fit:cover;display:block}' +
    '.w .count{position:absolute;right:10px;bottom:10px;background:rgba(7,28,47,.8);color:#fff;font-size:12px;font-weight:600;padding:3px 9px;border-radius:999px;pointer-events:none}' +
    '.w .nav{position:absolute;top:50%;transform:translateY(-50%);width:36px;height:36px;border-radius:50%;border:0;background:rgba(255,255,255,.9);color:var(--n);font-size:20px;line-height:1;cursor:pointer;display:none}' +
    '.w .ph:hover .nav{display:block}.w .nav.l{left:8px}.w .nav.r{right:8px}' +
    '.w .body{padding:14px 16px 16px;display:flex;flex-direction:column;gap:6px;flex:1}' +
    '.w .meta{color:var(--m);font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:.04em}' +
    '.w h3{margin:0;font-size:19px;letter-spacing:-.02em;line-height:1.25}' +
    '.w p.t{margin:0;color:#2B3B4B;font-size:15px;white-space:pre-line}' +
    '.w p.t.clip{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}' +
    '.w .more{align-self:flex-start;border:0;background:none;padding:0;color:var(--n);font:600 14px inherit;font-family:inherit;text-decoration:underline;cursor:pointer}' +
    '.w .cta{display:flex;justify-content:center;margin-top:24px}' +
    '.w .cta a{display:inline-flex;align-items:center;min-height:50px;padding:0 26px;border-radius:14px;background:var(--n);color:#fff;font-weight:600;text-decoration:none}' +
    '.w .empty{color:var(--m);padding:20px 0}' +
    '.lb{position:fixed;inset:0;z-index:2147483000;background:rgba(4,14,24,.94);display:flex;align-items:center;justify-content:center;padding:20px}' +
    '.lb img{max-width:100%;max-height:100%;border-radius:10px}' +
    '.lb button{position:absolute;top:14px;right:14px;width:44px;height:44px;border-radius:50%;border:0;background:#fff;color:#071C2F;font-size:22px;cursor:pointer}';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function abs(u) { return /^\/api\/work-image\?/.test(u) ? origin + u : ''; }
  function when(d) { try { return new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
  function safeLink(u) { return /^https?:\/\//i.test(u || '') ? u : ''; }

  function render(data) {
    var posts = (data.posts || []).slice(0, limit), biz = data.business || {};
    var book = safeLink(biz.link);
    var html = '<div class="w">' + (heading && heading !== 'none' ? '<h2>' + esc(heading) + '</h2><p class="lead">Real cars we detailed for neighbors around North Atlanta, straight from the job.</p>' : '');
    if (!posts.length) html += '<div class="empty">New photos are on the way.</div>';
    else html += '<div class="grid">' + posts.map(function (p) {
      var photos = (p.photos || []).map(abs).filter(Boolean);
      var meta = [p.town, when(p.date)].filter(Boolean).join(' · ');
      return '<article class="card"><div class="ph"><div class="strip">' + photos.map(function (u, i) {
        return '<button type="button" data-full="' + esc(u) + '" aria-label="Open photo ' + (i + 1) + '"><img src="' + esc(u) + '" alt="' + esc((p.title || 'Detailing job') + ', photo ' + (i + 1)) + '" loading="lazy" decoding="async"></button>';
      }).join('') + '</div>' + (photos.length > 1 ? '<span class="count">1 / ' + photos.length + '</span><button class="nav l" type="button" aria-label="Previous photo">&#8249;</button><button class="nav r" type="button" aria-label="Next photo">&#8250;</button>' : '') +
        '</div><div class="body">' + (meta ? '<div class="meta">' + esc(meta) + '</div>' : '') + '<h3>' + esc(p.title) + '</h3>' +
        (p.text ? '<p class="t clip">' + esc(p.text) + '</p><button class="more" type="button" hidden>Read more</button>' : '') + '</div></article>';
    }).join('') + '</div>';
    if (book) html += '<div class="cta"><a href="' + esc(book) + '" target="_top">Book your detail</a></div>';
    root.innerHTML = '<style>' + css + '</style>' + html + '</div>';
    wire();
  }

  function wire() {
    Array.prototype.forEach.call(root.querySelectorAll('.ph'), function (ph) {
      var strip = ph.querySelector('.strip'), count = ph.querySelector('.count'), n = strip.children.length;
      var at = function () { return Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth)); };
      if (count) strip.addEventListener('scroll', function () { count.textContent = (at() + 1) + ' / ' + n; }, { passive: true });
      var go = function (d) { strip.scrollTo({ left: ((at() + d + n) % n) * strip.clientWidth, behavior: 'smooth' }); };
      var l = ph.querySelector('.nav.l'), r = ph.querySelector('.nav.r');
      if (l) l.onclick = function () { go(-1); }; if (r) r.onclick = function () { go(1); };
    });
    Array.prototype.forEach.call(root.querySelectorAll('p.t'), function (t) {
      var more = t.nextElementSibling;
      if (t.scrollHeight > t.clientHeight + 2) { more.hidden = false; more.onclick = function () { t.classList.remove('clip'); more.hidden = true; }; }
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-full]'), function (b) {
      b.onclick = function () {
        var lb = document.createElement('div'); lb.className = 'lb';
        lb.innerHTML = '<img src="' + esc(b.dataset.full) + '" alt=""><button type="button" aria-label="Close">&times;</button>';
        lb.onclick = function () { lb.remove(); document.removeEventListener('keydown', key); };
        var key = function (e) { if (e.key === 'Escape') lb.onclick(); };
        document.addEventListener('keydown', key);
        root.querySelector('.w').appendChild(lb);
      };
    });
  }

  fetch(origin + '/api/work?limit=' + limit).then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
    .then(render).catch(function () { root.innerHTML = ''; });
})();
