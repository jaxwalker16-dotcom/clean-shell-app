/* Shared customer-facing pages: portal (quotes, signature, deposit, invoice, condition report, membership) and booking. */
const PortalUI = (() => {
  const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $m = n => { n = Math.round((+n || 0) * 100) / 100; return '$' + n.toLocaleString(undefined, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); };
  const safe = u => /^(https:\/\/|\/api\/|blob:|data:image\/)/i.test(String(u || '')) ? String(u) : '';
  const lkey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const fmtDay = (d, t) => { if (!d) return ''; const x = new Date(d + 'T' + (t || '12:00') + ':00'); return x.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) + (t ? ' at ' + x.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''); };

  function sigPad(box) {
    box.innerHTML = '<canvas></canvas><span class="hint">Sign here</span><button type="button">Clear</button>';
    const c = box.querySelector('canvas'), hint = box.querySelector('.hint'); let drew = false, down = false, last;
    const fit = () => { const r = c.getBoundingClientRect(), d = window.devicePixelRatio || 1; c.width = r.width * d; c.height = r.height * d; const x = c.getContext('2d'); x.scale(d, d); x.lineWidth = 2.4; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#071C2F'; };
    requestAnimationFrame(fit);
    const pt = ev => { const r = c.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    c.onpointerdown = ev => { down = true; last = pt(ev); c.setPointerCapture(ev.pointerId); hint.style.display = 'none'; };
    c.onpointermove = ev => { if (!down) return; const p = pt(ev), x = c.getContext('2d'); x.beginPath(); x.moveTo(last[0], last[1]); x.lineTo(p[0], p[1]); x.stroke(); last = p; drew = true; };
    c.onpointerup = c.onpointercancel = () => { down = false; };
    box.querySelector('button').onclick = () => { c.getContext('2d').clearRect(0, 0, c.width, c.height); drew = false; hint.style.display = ''; };
    return { signed: () => drew, data: () => c.toDataURL('image/png') };
  }

  function quoteCard(job, b) {
    const q = job.quote, ap = q.approved, opts = q.options || [];
    const pick = ap ? ap.option : (q.pick ?? 0);
    return `<div class="pcard" data-job="${e(job.id)}">
      <h2>${ap ? 'Approved' : opts.length > 1 ? 'Choose your package' : 'Your quote'}</h2>
      <div class="muted">${e([job.vehicle, fmtDay(job.date, job.time)].filter(Boolean).join(' · '))}</div>
      <div class="opts">${opts.map((o, i) => `<button type="button" class="opt ${i === pick ? 'on' : ''}" data-opt="${i}" ${ap ? 'disabled' : ''}>
        <span class="top"><b>${e(o.label || 'Option ' + (i + 1))}</b><span class="price">${$m(o.total)}</span></span>
        <ul>${(o.items || []).map(it => `<li>${e(it.name)}</li>`).join('')}</ul>${o.discount ? `<span class="muted">Includes ${$m(o.discount)} off</span>` : ''}</button>`).join('')}</div>
      ${q.deposit && q.deposit.amount ? `<div class="note">A ${q.deposit.pct ? q.deposit.pct + '% ' : ''}deposit of <b>${$m(q.deposit.amount)}</b> holds your spot.${q.deposit.paid ? ' <span class="tag">Deposit received</span>' : ''}</div>` : ''}
      ${q.terms && q.terms.length ? `<details class="note" style="background:#F6F7F5"><summary><b>Terms</b></summary>${q.terms.map(t => `<p style="margin:8px 0 0"><b>${e(t.title)}</b><br>${e(t.text).replace(/\n/g, '<br>')}</p>`).join('')}</details>` : ''}
      ${ap ? `<div class="note"><span class="tag">Signed</span> by ${e(ap.name || 'you')} on ${new Date(ap.at).toLocaleDateString()}</div>
        ${q.deposit && q.deposit.amount && !q.deposit.paid && safe(b.payLink) ? `<a class="btn alt" href="${e(safe(b.payLink))}" target="_blank" rel="noopener">Pay ${$m(q.deposit.amount)} deposit</a>` : ''}`
      : `<label>Your name</label><input data-name autocomplete="name" placeholder="Full name">
        <label>Signature</label><div class="sig" data-sig></div>
        <button type="button" class="btn" data-approve>Approve${opts.length > 1 ? ' selected package' : ''}</button><div class="err" data-err></div>`}
    </div>`;
  }
  function invoiceCard(job, b) {
    const iv = job.invoice;
    return `<div class="pcard"><h2>${iv.paid ? 'Paid. Thank you!' : 'Invoice'}</h2><div class="muted">${e([job.vehicle, fmtDay(job.date)].filter(Boolean).join(' · '))}</div>
      <div class="rows">${(iv.items || []).map(it => `<div><span>${e(it.name)}</span><span>${$m(it.amount)}</span></div>`).join('')}
        ${iv.discount ? `<div><span>Discount</span><span>-${$m(iv.discount)}</span></div>` : ''}${iv.friend ? `<div><span>New friend discount</span><span>-${$m(iv.friend)}</span></div>` : ''}${iv.credit ? `<div><span>Referral credit</span><span>-${$m(iv.credit)}</span></div>` : ''}${iv.tax ? `<div><span>Tax</span><span>${$m(iv.tax)}</span></div>` : ''}
        ${iv.depositPaid ? `<div><span>Deposit paid</span><span>-${$m(iv.depositPaid)}</span></div>` : ''}
        <div class="big"><span>${iv.paid ? 'Total' : 'Balance due'}</span><span>${$m(iv.paid ? iv.total : iv.balance)}</span></div></div>
      ${!iv.paid && safe(b.payLink) ? `<a class="btn alt" href="${e(safe(b.payLink))}" target="_blank" rel="noopener">Pay ${$m(iv.balance)}</a>` : ''}
      ${iv.paid && safe(b.reviewLink) ? `<a class="btn line" href="${e(safe(b.reviewLink))}" target="_blank" rel="noopener">Leave a Google review</a>` : ''}</div>`;
  }
  function reportCard(job) {
    const r = job.report;
    return `<div class="pcard"><h2>Vehicle condition report</h2><div class="muted">${e([job.vehicle, fmtDay(job.date)].filter(Boolean).join(' · '))}</div>
      ${r.note ? `<div class="note">${e(r.note).replace(/\n/g, '<br>')}</div>` : ''}
      ${(r.checklist || []).map(u => safe(u) ? `<div class="sheet"><img src="${e(safe(u))}" alt="Signed pre-detail checklist" loading="lazy"></div>` : '').join('')}
      ${(r.befores || []).length ? `<div class="gal">${r.befores.map(p => safe(p.url) ? `<figure><img src="${e(safe(p.url))}" alt="" loading="lazy"><figcaption>${e(p.label || '')}</figcaption></figure>` : '').join('')}</div>` : ''}</div>`;
  }

  function render(root, doc, api) {
    const b = doc.business || {}, c = doc.customer || {};
    const jobs = (doc.jobs || []).slice().sort((a, z) => String(z.date || '').localeCompare(String(a.date || '')));
    const next = jobs.find(j => j.date && j.date >= lkey(new Date()) && j.status !== 'Done');
    root.innerHTML = `<div class="pc"><div class="ph"><small>${e(b.name || 'Clean Shell Detailing')}</small><h1>Hi ${e(c.first || c.name || 'there')}</h1>
      ${next ? `<p>Next detail: ${e(fmtDay(next.date, next.time))}</p>` : ''}</div><div class="pw">
      ${jobs.map(j => (j.quote && (j.quote.options || []).length && !(j.invoice && j.invoice.paid) ? quoteCard(j, b) : '') + (j.invoice ? invoiceCard(j, b) : '') + (j.report ? reportCard(j) : '')).join('')}
      ${doc.membership ? `<div class="pcard"><h2>${e(doc.membership.plan)}</h2><div class="muted">${$m(doc.membership.price)} every ${e(doc.membership.interval)} weeks${doc.membership.next ? ' · next visit around ' + e(fmtDay(doc.membership.next)) : ''}</div>${doc.membership.includes ? `<div class="note">${e(doc.membership.includes)}</div>` : ''}</div>` : ''}
      ${doc.credit ? `<div class="pcard"><h2>${doc.credit.balance ? 'Your credit: ' + $m(doc.credit.balance) : 'Send a friend, get $50 off'}</h2>
        ${doc.credit.balance ? `<div class="muted">As of ${e(fmtDay(doc.credit.asOf))}. Covers up to half of a visit.${doc.credit.next ? ' ' + $m(doc.credit.next.amt) + ' expires ' + e(new Date(doc.credit.next.date + 'T12:00:00').toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })) + '.' : ''}</div>` : ''}
        <div class="note">When a new friend's first detail is $200 or more, they get $25 off and you get $50 credit. At $600 or more, you get $100. Have them give us your name when they book.</div></div>` : ''}
      ${doc.bookUrl ? `<a class="btn line" href="${e(doc.bookUrl)}">Book another detail</a>` : ''}
      <footer><p>${e([b.phone, b.link].filter(Boolean).join(' · '))}</p></footer></div></div>`;
    root.querySelectorAll('[data-job]').forEach(card => {
      const job = jobs.find(j => j.id === card.dataset.job); let pick = job.quote.pick ?? 0;
      card.querySelectorAll('[data-opt]').forEach(o => o.onclick = () => { pick = +o.dataset.opt; card.querySelectorAll('[data-opt]').forEach(x => x.classList.toggle('on', x === o)); });
      const sb = card.querySelector('[data-sig]'); if (!sb) return;
      const pad = sigPad(sb);
      card.querySelector('[data-approve]').onclick = async ev => {
        const err = card.querySelector('[data-err]'), name = card.querySelector('[data-name]').value.trim();
        if (!name) { err.textContent = 'Please add your name.'; return; }
        if (!pad.signed()) { err.textContent = 'Please sign above.'; return; }
        ev.target.disabled = true; ev.target.textContent = 'Sending…'; err.textContent = '';
        try { await api.approve(job.id, pick, name, pad.data()); job.quote.approved = { at: Date.now(), option: pick, name }; render(root, doc, api); }
        catch (x) { err.textContent = x.message || 'Something went wrong. Please try again.'; ev.target.disabled = false; ev.target.textContent = 'Approve'; }
      };
    });
  }

  function renderBooking(root, cfg, submit) {
    const b = cfg.business || {}, svcs = cfg.services || [], hours = cfg.hours || { start: '08:00', end: '17:00', days: [1, 2, 3, 4, 5, 6] };
    const dur = (+cfg.duration || 3) * 60, step = 60, lead = +cfg.leadDays || 1, span = +cfg.maxDays || 21;
    const st = { svc: 0, size: 'M', date: null, time: null };
    const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; }, toT = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    const days = []; for (let i = lead; i < lead + span; i++) { const d = new Date(); d.setDate(d.getDate() + i); const k = lkey(d); if (((hours.days || []).includes(d.getDay()) && !(hours.off || []).includes(k)) || (hours.extra || []).includes(k)) days.push(k); }
    const slots = date => { const out = [], busy = (cfg.busy || []).filter(x => x.date === date); for (let m = toMin(hours.start); m + dur <= toMin(hours.end); m += step) { const clash = busy.some(x => m < toMin(x.end) && m + dur > toMin(x.start)); out.push({ t: toT(m), ok: !clash }); } return out; };
    const priceOf = (s, size) => s.prices ? s.prices[size] : s.price;
    const draw = () => {
      const s = svcs[st.svc] || {};
      root.innerHTML = `<div class="pc"><div class="ph"><small>${e(b.name || 'Clean Shell Detailing')}</small><h1>Book a detail</h1><p>We come to you.</p></div><div class="pw">
        <div class="pcard"><h2>Service</h2><div class="opts">${svcs.map((x, i) => `<button type="button" class="opt ${i === st.svc ? 'on' : ''}" data-svc="${i}"><span class="top"><b>${e(x.name)}</b><span class="price">${priceOf(x, st.size) != null ? (x.prices ? 'from ' : '') + $m(x.prices ? Math.min(...Object.values(x.prices).filter(v => v != null)) : x.price) : ''}</span></span>${x.desc ? `<ul style="list-style:none;padding:0"><li>${e(x.desc)}</li></ul>` : ''}</button>`).join('')}</div>
          ${s.prices ? `<label>Vehicle size</label><div class="chips">${[['S', 'Small'], ['M', 'Medium'], ['L', 'Large']].map(([k, n]) => `<button type="button" class="chip ${st.size === k ? 'on' : ''}" data-size="${k}">${n}${s.prices[k] != null ? ' · ' + $m(s.prices[k]) : ''}</button>`).join('')}</div>` : ''}</div>
        <div class="pcard"><h2>Day</h2><div class="days">${days.map(d => { const x = new Date(d + 'T12:00:00'); return `<button type="button" class="day ${d === st.date ? 'on' : ''}" data-day="${d}"><small>${x.toLocaleDateString([], { weekday: 'short' })}</small><b>${x.getDate()}</b></button>`; }).join('')}</div>
          ${st.date ? `<label>Start time</label><div class="chips">${slots(st.date).map(x => `<button type="button" class="chip ${x.t === st.time ? 'on' : ''}" data-time="${x.t}" ${x.ok ? '' : 'disabled'}>${new Date('2000-01-01T' + x.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</button>`).join('')}</div>` : ''}</div>
        <div class="pcard"><h2>Your details</h2>
          <label>Vehicle</label><input id="bk_vehicle" placeholder="Year, make, model">
          <label>Address</label><input id="bk_address" autocomplete="street-address" placeholder="Where should we come?">
          <label>City</label><input id="bk_city" autocomplete="address-level2">
          <div class="two"><div><label>Name</label><input id="bk_name" autocomplete="name"></div><div><label>Phone</label><input id="bk_phone" type="tel" autocomplete="tel"></div></div>
          <label>Email (optional)</label><input id="bk_email" type="email" autocomplete="email">
          <label>Did a friend send you? (optional)</label><input id="bk_referredBy" placeholder="Their first and last name">
          <label>Anything we should know?</label><textarea id="bk_notes" rows="3" placeholder="Pet hair, stains, gate code…"></textarea>
          <input class="hp" id="bk_website" tabindex="-1" autocomplete="off" aria-hidden="true">
          <button type="button" class="btn" id="bk_go">Request this time</button><div class="err" id="bk_err"></div>
          <p class="muted" style="margin-top:10px">We'll text to confirm.</p></div>
        <footer>${e([b.phone, b.link].filter(Boolean).join(' · '))}</footer></div></div>`;
      const keep = ['vehicle', 'address', 'city', 'name', 'phone', 'email', 'referredBy', 'notes'];
      keep.forEach(k => { const i = root.querySelector('#bk_' + k); if (draw.v && draw.v[k]) i.value = draw.v[k]; i.oninput = () => { draw.v = draw.v || {}; draw.v[k] = i.value; }; });
      root.querySelectorAll('[data-svc]').forEach(x => x.onclick = () => { st.svc = +x.dataset.svc; draw(); });
      root.querySelectorAll('[data-size]').forEach(x => x.onclick = () => { st.size = x.dataset.size; draw(); });
      root.querySelectorAll('[data-day]').forEach(x => x.onclick = () => { st.date = x.dataset.day; st.time = null; draw(); });
      root.querySelectorAll('[data-time]').forEach(x => x.onclick = () => { st.time = x.dataset.time; draw(); });
      root.querySelector('#bk_go').onclick = async ev => {
        const v = Object.fromEntries(keep.map(k => [k, root.querySelector('#bk_' + k).value.trim()])), err = root.querySelector('#bk_err');
        if (!st.date || !st.time) { err.textContent = 'Pick a day and time.'; return; }
        if (!v.name || !v.phone) { err.textContent = 'Add your name and phone.'; return; }
        ev.target.disabled = true; ev.target.textContent = 'Sending…';
        try {
          await submit({ ...v, service: s.name, size: s.prices ? st.size : '', date: st.date, time: st.time, website: root.querySelector('#bk_website').value });
          root.innerHTML = `<div class="pc"><div class="ph"><small>${e(b.name || 'Clean Shell Detailing')}</small><h1>Request sent</h1></div><div class="pw"><div class="pcard done"><span class="ok">✓</span><h2 style="margin-top:14px">Thanks, ${e(v.name.split(' ')[0])}!</h2><p class="muted">${e(s.name)} · ${e(fmtDay(st.date, st.time))}</p><p class="muted">We'll text you shortly to confirm.</p></div></div></div>`;
        } catch (x) { err.textContent = x.message || 'Could not send. Please try again.'; ev.target.disabled = false; ev.target.textContent = 'Request this time'; }
      };
    };
    draw();
  }
  return { render, renderBooking, sigPad };
})();
